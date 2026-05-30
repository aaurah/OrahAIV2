import { Router } from "express";
import { db } from "@workspace/db";
import { messagesTable, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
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
  const messages = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(messagesTable.createdAt);
  res.json(messages.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })));
});

// Streaming chat endpoint (SSE) — supports text + image attachments (vision)
router.post("/projects/:id/chat", async (req, res) => {
  const projectId = parseInt(req.params.id);

  const { content, images, videos, aiEndpoint, aiModel } = req.body as {
    content: string;
    images?: string[];
    videos?: string[];
    aiEndpoint?: string; // custom Ollama base URL e.g. http://localhost:11434/v1
    aiModel?: string;    // e.g. "llama3", "mistral", "deepseek-coder"
  };

  if (!content && !images?.length && !videos?.length) {
    return res.status(400).json({ error: "content or media required" });
  }

  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));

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

  // Load history
  const history = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(messagesTable.createdAt);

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
      // Normalize: Ollama's OpenAI-compat path is /v1, strip trailing slash
      const baseURL = aiEndpoint.replace(/\/+$/, "");
      client = new OpenAI({ baseURL, apiKey: "ollama" });
      modelName = aiModel || "llama3";
    } else {
      client = getOpenAIClient();
      modelName = aiModel || "gpt-4o-mini";
    }

    const recent = history.slice(0, -1).slice(-6);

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

    const stream = await client.chat.completions.create({
      model: modelName,
      max_tokens: 1024,
      stream: true,
      messages: [
        {
          role: "system",
          content: `You are OrahAI, a coding assistant. Project: "${project?.name ?? "Unknown"}" (${project?.language ?? "unknown"}). Be brief and direct. Use markdown code blocks. When given images or videos, describe and analyze them helpfully.`,
        },
        ...recent.map(m => ({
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
  const projectId = parseInt(req.params.id);
  const { role, content } = req.body as { role?: string; content?: string };
  if (!role || !content) { res.status(400).json({ error: "role and content required" }); return; }
  const [msg] = await db.insert(messagesTable).values({ projectId, role, content }).returning();
  res.json({ id: msg.id });
});

router.delete("/projects/:id/chat/clear", async (req, res) => {
  const projectId = parseInt(req.params.id);
  await db.delete(messagesTable).where(eq(messagesTable.projectId, projectId));
  res.status(204).end();
});

export default router;
