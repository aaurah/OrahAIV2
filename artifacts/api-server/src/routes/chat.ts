import { Router } from "express";
import { db } from "@workspace/db";
import { messagesTable, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { SendMessageBody } from "@workspace/api-zod";
import OpenAI from "openai";

const router = Router();

function getOpenAIClient() {
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder";
  if (!baseURL) throw new Error("AI_INTEGRATIONS_OPENAI_BASE_URL not set");
  return new OpenAI({ baseURL, apiKey });
}

router.get("/projects/:id/chat", async (req, res) => {
  const projectId = parseInt(req.params.id);
  const messages = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(messagesTable.createdAt);
  res.json(messages.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })));
});

// Streaming chat endpoint (SSE)
router.post("/projects/:id/chat", async (req, res) => {
  const projectId = parseInt(req.params.id);

  let body: { content: string };
  try {
    body = SendMessageBody.parse(req.body);
  } catch {
    return res.status(400).json({ error: "content is required" });
  }

  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));

  // Save user message
  await db.insert(messagesTable).values({ projectId, role: "user", content: body.content });

  // Load history
  const history = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(messagesTable.createdAt);

  // SSE headers — keeps connection alive so mobile never times out
  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.setHeader("X-Accel-Buffering", "no");
  res.flushHeaders();

  let fullContent = "";

  try {
    const client = getOpenAIClient();
    const stream = await client.chat.completions.create({
      model: "gpt-5",
      max_completion_tokens: 8192,
      stream: true,
      messages: [
        {
          role: "system",
          content: `You are OrahAI, an expert coding assistant embedded in a code editor. The user is working on project: "${project?.name ?? "Unknown"}" (language: ${project?.language ?? "unknown"}). Be concise and helpful. Provide code examples when relevant. Format code in markdown code blocks.`,
        },
        ...history.slice(0, -1).map(m => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user", content: body.content },
      ],
    });

    for await (const chunk of stream) {
      const content = chunk.choices[0]?.delta?.content;
      if (content) {
        fullContent += content;
        res.write(`data: ${JSON.stringify({ content })}\n\n`);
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

router.delete("/projects/:id/chat/clear", async (req, res) => {
  const projectId = parseInt(req.params.id);
  await db.delete(messagesTable).where(eq(messagesTable.projectId, projectId));
  res.status(204).end();
});

export default router;
