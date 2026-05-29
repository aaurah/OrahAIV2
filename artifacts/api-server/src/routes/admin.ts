import { Router } from "express";
import { db } from "@workspace/db";
import { projectsTable, filesTable, messagesTable, usersTable } from "@workspace/db";
import { count } from "drizzle-orm";

const router = Router();

router.get("/stats", async (req, res) => {
  const [[{ totalProjects }], [{ totalFiles }], [{ totalMessages }], [{ totalUsers }]] = await Promise.all([
    db.select({ totalProjects: count() }).from(projectsTable),
    db.select({ totalFiles: count() }).from(filesTable),
    db.select({ totalMessages: count() }).from(messagesTable),
    db.select({ totalUsers: count() }).from(usersTable),
  ]);
  res.json({ totalProjects, totalFiles, totalMessages, totalUsers });
});

router.get("/admin/users", async (req, res) => {
  const users = await db.select().from(usersTable).orderBy(usersTable.createdAt);
  res.json(users.map(u => ({
    ...u,
    createdAt: u.createdAt.toISOString(),
  })));
});

export default router;
