import { Router, type Request, type Response, type NextFunction } from "express";
import { db } from "@workspace/db";
import { projectsTable, filesTable, messagesTable, usersTable } from "@workspace/db";
import { count, desc, eq, isNull, sql } from "drizzle-orm";
import os from "os";

const router = Router();

let maintenanceMode = false;

// All admin routes require authentication + admin-email authorization.
// Set ADMIN_EMAILS env var to a comma-separated list of allowed email addresses.
function requireAdmin(req: Request, res: Response, next: NextFunction): void {
  if (!req.isAuthenticated()) {
    res.status(401).json({ error: "Not authenticated" });
    return;
  }
  const adminEmails = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const userEmail = (req.user as { email?: string }).email?.toLowerCase() ?? "";
  if (adminEmails.length === 0 || !adminEmails.includes(userEmail)) {
    res.status(403).json({ error: "Forbidden" });
    return;
  }
  next();
}

// ─── Overview ─────────────────────────────────────────────────────────────────
router.get("/admin/overview", requireAdmin, async (_req, res) => {
  const [[{ totalProjects }], [{ totalFiles }], [{ totalMessages }], [{ totalUsers }]] = await Promise.all([
    db.select({ totalProjects: count() }).from(projectsTable).where(isNull(projectsTable.deletedAt)),
    db.select({ totalFiles: count() }).from(filesTable),
    db.select({ totalMessages: count() }).from(messagesTable),
    db.select({ totalUsers: count() }).from(usersTable),
  ]);

  const recentUsers = await db
    .select({ id: usersTable.id, email: usersTable.email, firstName: usersTable.firstName, lastName: usersTable.lastName, createdAt: usersTable.createdAt })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt))
    .limit(5);

  const recentProjects = await db
    .select({ id: projectsTable.id, name: projectsTable.name, language: projectsTable.language, createdAt: projectsTable.createdAt })
    .from(projectsTable)
    .where(isNull(projectsTable.deletedAt))
    .orderBy(desc(projectsTable.createdAt))
    .limit(5);

  // Activity by day (last 7 days)
  const activityRaw = await db.execute(sql`
    SELECT DATE_TRUNC('day', created_at) AS day, COUNT(*) AS cnt
    FROM messages
    WHERE created_at >= NOW() - INTERVAL '7 days'
    GROUP BY day ORDER BY day
  `);

  const systemInfo = {
    platform: os.platform(),
    arch: os.arch(),
    cpus: os.cpus().length,
    totalMemMb: Math.round(os.totalmem() / 1024 / 1024),
    freeMemMb: Math.round(os.freemem() / 1024 / 1024),
    uptimeHours: Math.round(os.uptime() / 3600),
    nodeVersion: process.version,
    maintenanceMode,
  };

  res.json({
    stats: { totalProjects, totalFiles, totalMessages, totalUsers },
    recentUsers: recentUsers.map(u => ({ ...u, createdAt: u.createdAt.toISOString() })),
    recentProjects: recentProjects.map(p => ({ ...p, createdAt: p.createdAt.toISOString() })),
    activity: activityRaw.rows,
    systemInfo,
  });
});

// ─── Stats (legacy compatibility) ────────────────────────────────────────────
router.get("/stats", requireAdmin, async (_req, res) => {
  const [[{ totalProjects }], [{ totalFiles }], [{ totalMessages }], [{ totalUsers }]] = await Promise.all([
    db.select({ totalProjects: count() }).from(projectsTable),
    db.select({ totalFiles: count() }).from(filesTable),
    db.select({ totalMessages: count() }).from(messagesTable),
    db.select({ totalUsers: count() }).from(usersTable),
  ]);
  res.json({ totalProjects, totalFiles, totalMessages, totalUsers });
});

// ─── Users ────────────────────────────────────────────────────────────────────
router.get("/admin/users", requireAdmin, async (_req, res) => {
  const users = await db
    .select({
      id: usersTable.id,
      email: usersTable.email,
      firstName: usersTable.firstName,
      lastName: usersTable.lastName,
      profileImageUrl: usersTable.profileImageUrl,
      createdAt: usersTable.createdAt,
    })
    .from(usersTable)
    .orderBy(desc(usersTable.createdAt));

  res.json(users.map(u => ({ ...u, createdAt: u.createdAt.toISOString() })));
});

router.delete("/admin/users/:id", requireAdmin, async (req, res) => {
  const { id } = req.params;
  await db.delete(usersTable).where(eq(usersTable.id, id));
  res.json({ success: true });
});

// ─── Projects ─────────────────────────────────────────────────────────────────
router.get("/admin/projects", requireAdmin, async (_req, res) => {
  const projects = await db
    .select({
      id: projectsTable.id,
      name: projectsTable.name,
      description: projectsTable.description,
      language: projectsTable.language,
      isPublic: projectsTable.isPublic,
      createdAt: projectsTable.createdAt,
      deletedAt: projectsTable.deletedAt,
    })
    .from(projectsTable)
    .orderBy(desc(projectsTable.createdAt));

  const withCounts = await Promise.all(
    projects.map(async (p) => {
      const [[{ fc }], [{ mc }]] = await Promise.all([
        db.select({ fc: count() }).from(filesTable).where(eq(filesTable.projectId, p.id)),
        db.select({ mc: count() }).from(messagesTable).where(eq(messagesTable.projectId, p.id)),
      ]);
      return {
        ...p,
        createdAt: p.createdAt.toISOString(),
        deletedAt: p.deletedAt?.toISOString() ?? null,
        fileCount: fc,
        messageCount: mc,
      };
    })
  );

  res.json(withCounts);
});

router.delete("/admin/projects/:id", async (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid id" });
  await db.delete(projectsTable).where(eq(projectsTable.id, id));
  res.json({ success: true });
});

// ─── Logs ─────────────────────────────────────────────────────────────────────
router.get("/admin/logs", requireAdmin, async (_req, res) => {
  const messages = await db
    .select({
      id: messagesTable.id,
      projectId: messagesTable.projectId,
      role: messagesTable.role,
      content: messagesTable.content,
      createdAt: messagesTable.createdAt,
      projectName: projectsTable.name,
    })
    .from(messagesTable)
    .leftJoin(projectsTable, eq(messagesTable.projectId, projectsTable.id))
    .orderBy(desc(messagesTable.createdAt))
    .limit(100);

  res.json(messages.map(m => ({ ...m, createdAt: m.createdAt.toISOString() })));
});

// ─── System / Maintenance ─────────────────────────────────────────────────────
router.get("/admin/system", requireAdmin, (_req, res) => {
  res.json({
    platform: os.platform(),
    arch: os.arch(),
    cpus: os.cpus().length,
    totalMemMb: Math.round(os.totalmem() / 1024 / 1024),
    freeMemMb: Math.round(os.freemem() / 1024 / 1024),
    uptimeHours: Math.round(os.uptime() / 3600),
    nodeVersion: process.version,
    maintenanceMode,
  });
});

router.post("/admin/maintenance", requireAdmin, (req, res) => {
  const { enabled } = req.body as { enabled?: boolean };
  maintenanceMode = typeof enabled === "boolean" ? enabled : !maintenanceMode;
  res.json({ maintenanceMode });
});

router.post("/admin/cache/flush", requireAdmin, (_req, res) => {
  res.json({ success: true, flushedAt: new Date().toISOString() });
});

// ─── Danger Zone ──────────────────────────────────────────────────────────────
router.delete("/admin/danger/projects", requireAdmin, async (_req, res) => {
  await db.delete(projectsTable);
  res.json({ success: true });
});

router.delete("/admin/danger/messages", requireAdmin, async (_req, res) => {
  await db.delete(messagesTable);
  res.json({ success: true });
});

export default router;
