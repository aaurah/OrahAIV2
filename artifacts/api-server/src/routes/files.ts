import { Router } from "express";
import { db } from "@workspace/db";
import { filesTable } from "@workspace/db";
import { eq, and } from "drizzle-orm";
import { CreateFileBody, UpdateFileBody } from "@workspace/api-zod";

const router = Router({ mergeParams: true });

router.get("/projects/:id/files", async (req, res) => {
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  const files = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId));
  res.json(files.map(f => ({
    ...f,
    createdAt: f.createdAt.toISOString(),
    updatedAt: f.updatedAt.toISOString(),
  })));
});

router.post("/projects/:id/files", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  const body = CreateFileBody.parse(req.body);
  const [file] = await db.insert(filesTable).values({
    projectId,
    name: body.name,
    path: body.path,
    content: body.content ?? "",
  }).returning();
  res.status(201).json({
    ...file,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
  });
});

router.get("/projects/:id/files/:fileId", async (req, res) => {
  const projectId = parseInt(req.params.id);
  const fileId = parseInt(req.params.fileId);
  if (isNaN(projectId) || isNaN(fileId)) return res.status(400).json({ error: "Invalid id" });
  const [file] = await db.select().from(filesTable).where(
    and(eq(filesTable.id, fileId), eq(filesTable.projectId, projectId))
  );
  if (!file) return res.status(404).json({ error: "Not found" });
  res.json({
    ...file,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
  });
});

router.patch("/projects/:id/files/:fileId", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  const fileId = parseInt(req.params.fileId);
  if (isNaN(projectId) || isNaN(fileId)) return res.status(400).json({ error: "Invalid id" });
  const body = UpdateFileBody.parse(req.body);
  const [file] = await db.update(filesTable)
    .set({ ...body, updatedAt: new Date() })
    .where(and(eq(filesTable.id, fileId), eq(filesTable.projectId, projectId)))
    .returning();
  if (!file) return res.status(404).json({ error: "Not found" });
  res.json({
    ...file,
    createdAt: file.createdAt.toISOString(),
    updatedAt: file.updatedAt.toISOString(),
  });
});

router.delete("/projects/:id/files/:fileId", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  const fileId = parseInt(req.params.fileId);
  if (isNaN(projectId) || isNaN(fileId)) return res.status(400).json({ error: "Invalid id" });
  await db.delete(filesTable).where(
    and(eq(filesTable.id, fileId), eq(filesTable.projectId, projectId))
  );
  res.status(204).end();
});

export default router;
