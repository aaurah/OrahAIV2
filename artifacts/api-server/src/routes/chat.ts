import { Router } from "express";
import { db } from "@workspace/db";
import { messagesTable, projectsTable, filesTable } from "@workspace/db";
import { eq, desc } from "drizzle-orm";
import OpenAI from "openai";
import type { ChatCompletionContentPart } from "openai/resources/chat/completions";

const router = Router();

function getOpenAIClient() {
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder";
  if (!baseURL) throw new Error("AI_INTEGRATIONS_OPENAI_BASE_URL not set");
  return new OpenAI({ baseURL, apiKey });
}

/**
 * Parse the stored content — may be a plain string or a JSON blob
 * {"text":"...","images":["data:..."],"videos":["data:..."]}
 * Returns an OpenAI-compatible content string or content array.
 */
function parseStoredContent(raw: string): string | ChatCompletionContentPart[] {
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.text === "string") {
      const images: string[] = parsed.images ?? [];
      if (images.length === 0) return parsed.text || "(no text)";
      // Build vision content array
      const parts: ChatCompletionContentPart[] = [];
      if (parsed.text) parts.push({ type: "text", text: parsed.text });
      for (const img of images) {
        parts.push({ type: "image_url", image_url: { url: img, detail: "auto" } });
      }
      return parts;
    }
  } catch {}
  return raw;
}

router.get("/projects/:id/chat", async (req, res) => {
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  const messages = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(messagesTable.createdAt);
  res.json(messages.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })));
});

// Streaming chat endpoint (SSE) — supports text + image attachments (vision)
router.post("/projects/:id/chat", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });

  const { content, images, videos, aiEndpoint, aiModel, liteMode } = req.body as {
    content: string;
    images?: string[];
    videos?: string[];
    aiEndpoint?: string;
    aiModel?: string;
    liteMode?: boolean; // Economy / Lite mode: shorter responses, lower token budget
  };

  if (!content && !images?.length && !videos?.length) {
    return res.status(400).json({ error: "content or media required" });
  }

  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));

  // Load project files for context injection
  const projectFiles = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId));

  // Build file context (cap per-file at 2000 chars, total at 10000 chars)
  const MAX_FILE_CHARS = 2000;
  const MAX_TOTAL_CHARS = 10000;
  let fileContext = "";
  let totalChars = 0;
  for (const f of projectFiles) {
    if (totalChars >= MAX_TOTAL_CHARS) break;
    if (!f.content?.trim()) continue;
    const snippet = f.content.length > MAX_FILE_CHARS
      ? f.content.slice(0, MAX_FILE_CHARS) + "\n// ... (truncated)"
      : f.content;
    const block = `\`\`\`\n// ${f.path}\n${snippet}\n\`\`\`\n\n`;
    fileContext += block;
    totalChars += block.length;
  }

  // Build stored content: plain string when no media, JSON blob when media present
  const hasMedia = (images && images.length > 0) || (videos && videos.length > 0);
  const storedUserContent = hasMedia
    ? JSON.stringify({
        text: content || "",
        ...(images?.length ? { images } : {}),
        ...(videos?.length ? { videos } : {}),
      })
    : content;

  await db.insert(messagesTable).values({ projectId, role: "user", content: storedUserContent });

  // Load only recent history — avoid O(n²) growth as conversations get long.
  // Lite mode keeps fewer turns; standard keeps up to 20.
  const historyLimit = liteMode ? 6 : 20;
  const historyDesc = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(desc(messagesTable.createdAt))
    .limit(historyLimit);
  const history = historyDesc.reverse();

  // SSE headers
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let fullContent = "";

  try {
    // Use custom endpoint (Ollama etc.) if provided, otherwise default OrahAI proxy
    let client: OpenAI;
    let modelName: string;
    if (aiEndpoint) {
      // Only allow requests to localhost/127.0.0.1 to prevent SSRF attacks.
      let parsedEndpoint: URL;
      try { parsedEndpoint = new URL(aiEndpoint); } catch {
        return res.status(400).json({ error: "Invalid AI endpoint URL" });
      }
      const host = parsedEndpoint.hostname.toLowerCase();
      if (host !== "localhost" && host !== "127.0.0.1" && host !== "::1") {
        return res.status(400).json({ error: "Custom AI endpoint must point to localhost" });
      }
      const baseURL = aiEndpoint.replace(/\/+$/, "");
      client = new OpenAI({ baseURL, apiKey: "ollama" });
      modelName = aiModel || "llama3";
    } else {
      client = getOpenAIClient();
      modelName = aiModel || "gpt-4o-mini";
    }

    // Build the current user message content (with vision if images present)
    let currentUserContent: string | ChatCompletionContentPart[];
    if (images && images.length > 0) {
      const parts: ChatCompletionContentPart[] = [];
      if (content) parts.push({ type: "text", text: content });
      for (const img of images) {
        parts.push({ type: "image_url", image_url: { url: img, detail: "auto" } });
      }
      currentUserContent = parts;
    } else {
      currentUserContent = content || "(media attached)";
    }

    const systemPrompt = liteMode
      ? `You are OrahAI — a fast coding assistant. Project: "${project?.name ?? "Untitled"}" (${project?.language ?? "javascript"}). Be very concise. Use code blocks with filename comments (// filename.ext). Give short, direct answers.`
      : `You are OrahAI Copilot — an expert AI coding assistant embedded inside OrahAI, similar to GitHub Copilot or Replit AI. You have full visibility into the user's project files.

Project: "${project?.name ?? "Untitled"}" (${project?.language ?? "javascript"})

${fileContext ? `Current project files:\n\n${fileContext}` : "No files in this project yet."}

Your capabilities:
- Read, understand and modify any file in this project
- Generate complete, production-ready features from scratch
- Debug errors — when the user pastes an error, diagnose and fix it
- Explain code clearly at the right level for the user
- Suggest refactors and improvements
- Build multi-file features end-to-end

Rules for code output:
- Always use fenced markdown code blocks: \`\`\`html, \`\`\`js, \`\`\`css, etc.
- On the FIRST line inside the fence, write the filename as a comment: // index.html  or  // app.js  or  // style.css
- Generate COMPLETE file content — never truncate, never write "// rest of code here"
- For multi-file changes, use a separate code block for each file
- After code blocks, briefly explain what changed and why (1–3 sentences)
- Be direct and actionable — skip unnecessary preamble

When given images or videos, describe and analyse them, then suggest relevant code if applicable.`;

    // history already limited; drop the last entry (the message we just inserted)
    const contextMessages = history.slice(0, -1);

    const stream = await client.chat.completions.create({
      model: modelName,
      max_tokens: liteMode ? 512 : 4096,
      stream: true,
      messages: [
        { role: "system", content: systemPrompt },
        ...contextMessages.map(m => ({
          role: m.role as "user" | "assistant",
          content: parseStoredContent(m.content),
        })),
        { role: "user", content: currentUserContent },
      ],
    });

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        fullContent += delta;
        res.write(`data: ${JSON.stringify({ content: delta })}\n\n`);
      }
    }
  } catch (err: any) {
    const errMsg = "Sorry, I encountered an error. Please try again.";
    res.write(`data: ${JSON.stringify({ content: errMsg })}\n\n`);
    fullContent = errMsg;
    console.error("[chat] OpenAI error:", err?.message ?? err);
  }

  // Save assistant reply
  const [assistantMsg] = await db.insert(messagesTable).values({
    projectId,
    role: "assistant",
    content: fullContent || "No response.",
  }).returning();

  res.write(`data: ${JSON.stringify({ done: true, id: assistantMsg.id })}\n\n`);
  res.end();
});

// POST /projects/:id/chat/save — persist a single message (used by client-side Ollama mode)
router.post("/projects/:id/chat/save", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  const { role, content } = req.body as { role?: string; content?: string };
  if (!role || !content) { res.status(400).json({ error: "role and content required" }); return; }
  if (role !== "user" && role !== "assistant") {
    return res.status(400).json({ error: "role must be 'user' or 'assistant'" });
  }
  const [msg] = await db.insert(messagesTable).values({ projectId, role, content }).returning();
  res.json({ id: msg.id });
});

router.delete("/projects/:id/chat/clear", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  await db.delete(messagesTable).where(eq(messagesTable.projectId, projectId));
  res.status(204).end();
});

export default router;
