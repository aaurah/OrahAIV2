import { Router } from "express";
import { db } from "@workspace/db";
import { projectsTable, filesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import OpenAI from "openai";

const router = Router();

type GenStatus = "generating" | "done" | "error";
const genState = new Map<number, { status: GenStatus; fileCount: number; error?: string }>();

function getOpenAI() {
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder";
  if (!baseURL) throw new Error("AI_INTEGRATIONS_OPENAI_BASE_URL not set");
  return new OpenAI({ baseURL, apiKey });
}

const SYSTEM_PROMPT = `You are an expert code generator for web apps.
Given a project name and description, output a COMPLETE, working web app as a JSON object.
Return ONLY valid JSON, no markdown, no code fences.
Format:
{
  "files": [
    { "name": "index.html", "path": "/index.html", "content": "..." },
    { "name": "style.css", "path": "/style.css", "content": "..." },
    { "name": "app.js", "path": "/app.js", "content": "..." }
  ]
}
Rules:
- Use vanilla HTML + CSS + JavaScript unless a framework is explicitly requested
- Make the UI beautiful, modern, dark-themed with great UX
- The app must be fully functional, not a skeleton
- For weather apps: use the Open-Meteo free API (no key needed): https://api.open-meteo.com/v1/forecast
- For data apps: include realistic sample data
- Include a responsive layout
- CSS must be embedded in style.css and imported via <link>
- JS must be in app.js and imported via <script type="module"> or deferred
- Max 5 files total, keep each file under 400 lines`;

async function generateFiles(projectId: number, name: string, description: string) {
  const openai = getOpenAI();

  const completion = await openai.chat.completions.create({
    model: "gpt-4o-mini",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: `Project name: "${name}"\nDescription: "${description}"\n\nGenerate the complete app now.` },
    ],
    max_tokens: 6000,
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  let parsed: { files?: { name: string; path: string; content: string }[] };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("AI returned invalid JSON");
  }

  const files = parsed.files ?? [];
  if (files.length === 0) throw new Error("AI generated no files");

  // Delete any existing files first (re-generate)
  await db.delete(filesTable).where(eq(filesTable.projectId, projectId));

  // Insert generated files
  await db.insert(filesTable).values(
    files.map(f => ({
      projectId,
      name: f.name,
      path: f.path.startsWith("/") ? f.path : `/${f.name}`,
      content: f.content ?? "",
    }))
  );

  // Update project language based on files
  const hasTS = files.some(f => f.name.endsWith(".ts") || f.name.endsWith(".tsx"));
  const hasPy = files.some(f => f.name.endsWith(".py"));
  const language = hasTS ? "typescript" : hasPy ? "python" : "javascript";
  await db.update(projectsTable).set({ language, updatedAt: new Date() }).where(eq(projectsTable.id, projectId));

  return files.length;
}

// Start generation (fire and forget, returns 202 immediately)
router.post("/projects/:id/generate", async (req, res) => {
  const projectId = parseInt(req.params.id);
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
  if (!project) return res.status(404).json({ error: "Project not found" });

  // Already generating
  const existing = genState.get(projectId);
  if (existing?.status === "generating") {
    return res.status(202).json({ status: "generating" });
  }

  genState.set(projectId, { status: "generating", fileCount: 0 });
  res.status(202).json({ status: "generating" });

  // Generate in background
  generateFiles(projectId, project.name, project.description ?? project.name)
    .then(fileCount => {
      genState.set(projectId, { status: "done", fileCount });
      console.log(`[generate] Project ${projectId}: generated ${fileCount} files`);
    })
    .catch(err => {
      genState.set(projectId, { status: "error", fileCount: 0, error: String(err?.message ?? err) });
      console.error(`[generate] Project ${projectId} failed:`, err);
    });
});

// Poll generation status
router.get("/projects/:id/generate/status", async (req, res) => {
  const projectId = parseInt(req.params.id);
  const state = genState.get(projectId);
  if (!state) {
    // Check if project has files (generation may have been done in a previous server run)
    const files = await db.select({ id: filesTable.id }).from(filesTable).where(eq(filesTable.projectId, projectId));
    return res.json({ status: files.length > 0 ? "done" : "idle", fileCount: files.length });
  }
  res.json(state);
});

export default router;
