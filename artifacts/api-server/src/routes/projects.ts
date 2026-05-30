import { Router } from "express";
import { db } from "@workspace/db";
import { projectsTable } from "@workspace/db";
import { eq, isNull, isNotNull, or } from "drizzle-orm";
import { CreateProjectBody, UpdateProjectBody } from "@workspace/api-zod";

const router = Router();

function fmt(p: typeof projectsTable.$inferSelect) {
  return {
    ...p,
    createdAt: p.createdAt.toISOString(),
    updatedAt: p.updatedAt.toISOString(),
    deletedAt: p.deletedAt ? p.deletedAt.toISOString() : null,
  };
}

// Helper: returns a condition that scopes to the current user's projects.
// Includes legacy projects (userId IS NULL) alongside the user's own.
function ownerFilter(userId: string) {
  return or(eq(projectsTable.userId, userId), isNull(projectsTable.userId));
}

// Active projects only
router.get("/projects", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projects = await db.select().from(projectsTable)
    .where(isNull(projectsTable.deletedAt))
    .orderBy(projectsTable.updatedAt);
  res.json(projects.map(fmt));
});

router.post("/projects", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const body = CreateProjectBody.parse(req.body);
  const [project] = await db.insert(projectsTable).values({
    name: body.name,
    description: body.description,
    language: body.language ?? "javascript",
    isPublic: body.isPublic ?? false,
    userId: (req.user as { id: string }).id,
  }).returning();
  res.status(201).json(fmt(project));
});

router.get("/projects/bin", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projects = await db.select().from(projectsTable)
    .where(isNotNull(projectsTable.deletedAt))
    .orderBy(projectsTable.deletedAt);
  res.json(projects.map(fmt));
});

router.get("/projects/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, id));
  if (!project) return res.status(404).json({ error: "Not found" });
  res.json(fmt(project));
});

router.patch("/projects/:id", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const body = UpdateProjectBody.parse(req.body);
  const [project] = await db.update(projectsTable)
    .set({ ...body, updatedAt: new Date() })
    .where(eq(projectsTable.id, id))
    .returning();
  if (!project) return res.status(404).json({ error: "Not found" });
  res.json(fmt(project));
});

// Soft delete → bin
router.delete("/projects/:id", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  await db.update(projectsTable)
    .set({ deletedAt: new Date() })
    .where(eq(projectsTable.id, id));
  res.status(204).end();
});

// Restore from bin
router.post("/projects/:id/restore", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  const [project] = await db.update(projectsTable)
    .set({ deletedAt: null, updatedAt: new Date() })
    .where(eq(projectsTable.id, id))
    .returning();
  if (!project) return res.status(404).json({ error: "Not found" });
  res.json(fmt(project));
});

// Permanent delete
router.delete("/projects/:id/permanent", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  await db.delete(projectsTable).where(eq(projectsTable.id, id));
  res.status(204).end();
});

export default router;
