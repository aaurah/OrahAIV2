import { Router } from "express";
import { db } from "@workspace/db";
import { messagesTable } from "@workspace/db";
import { projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { SendMessageBody } from "@workspace/api-zod";
import OpenAI from "openai";

const router = Router();

function getOpenAIClient() {
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder";
  return new OpenAI({ baseURL, apiKey });
}

router.get("/projects/:id/chat", async (req, res) => {
  const projectId = parseInt(req.params.id);
  const messages = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(messagesTable.createdAt);
  res.json(messages.map(m => ({
    ...m,
    createdAt: m.createdAt.toISOString(),
  })));
});

router.post("/projects/:id/chat", async (req, res) => {
  const projectId = parseInt(req.params.id);
  const body = SendMessageBody.parse(req.body);

  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));

  const [userMsg] = await db.insert(messagesTable).values({
    projectId,
    role: "user",
    content: body.content,
  }).returning();

  const history = await db.select().from(messagesTable)
    .where(eq(messagesTable.projectId, projectId))
    .orderBy(messagesTable.createdAt);

  let aiContent = "";

  try {
    const client = getOpenAIClient();
    const completion = await client.chat.completions.create({
      model: "gpt-5-mini",
      messages: [
        {
          role: "system",
          content: `You are OrahAI, an expert coding assistant. You are helping the user with their project: "${project?.name ?? "Unknown"}" (language: ${project?.language ?? "unknown"}). Be concise, helpful, and provide code examples when relevant.`,
        },
        ...history.slice(0, -1).map(m => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
        { role: "user", content: body.content },
      ],
    });
    aiContent = completion.choices[0]?.message?.content ?? "I couldn't generate a response. Please try again.";
  } catch (err) {
    aiContent = "I'm OrahAI, your coding assistant. The AI backend is initializing — please try again shortly. In the meantime, feel free to explore the editor and manage your project files.";
  }

  const [assistantMsg] = await db.insert(messagesTable).values({
    projectId,
    role: "assistant",
    content: aiContent,
  }).returning();

  res.status(201).json({
    ...assistantMsg,
    createdAt: assistantMsg.createdAt.toISOString(),
  });
});

router.delete("/projects/:id/chat/clear", async (req, res) => {
  const projectId = parseInt(req.params.id);
  await db.delete(messagesTable).where(eq(messagesTable.projectId, projectId));
  res.status(204).end();
});

export default router;
