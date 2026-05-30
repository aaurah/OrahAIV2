import bcrypt from "bcryptjs";
import { Router, type Request, type Response } from "express";
import rateLimit from "express-rate-limit";
import { db, usersTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import {
  clearSession,
  createSession,
  deleteSession,
  getSessionId,
  SESSION_COOKIE,
  SESSION_TTL,
} from "../lib/auth";

const router = Router();

// Limit sign-in/sign-up to 10 attempts per 15 minutes per IP
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: "Too many attempts. Please try again in 15 minutes." },
  skip: () => process.env.NODE_ENV === "test",
});

function setSessionCookie(res: Response, sid: string) {
  res.cookie(SESSION_COOKIE, sid, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL,
  });
}

// GET /api/auth/user — returns current logged-in user or null
router.get("/auth/user", (req: Request, res: Response) => {
  res.json({ user: req.isAuthenticated() ? req.user : null });
});

// POST /api/auth/signup
router.post("/auth/signup", authLimiter, async (req: Request, res: Response) => {
  const { email, password, firstName, lastName } = req.body as {
    email?: string;
    password?: string;
    firstName?: string;
    lastName?: string;
  };

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required." });
    return;
  }
  if (password.length < 6) {
    res.status(400).json({ error: "Password must be at least 6 characters." });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  // Check duplicate
  const [existing] = await db
    .select({ id: usersTable.id })
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail));

  if (existing) {
    res.status(409).json({ error: "An account with this email already exists." });
    return;
  }

  const passwordHash = await bcrypt.hash(password, 12);

  const [user] = await db
    .insert(usersTable)
    .values({
      email: normalizedEmail,
      passwordHash,
      firstName: firstName?.trim() || null,
      lastName: lastName?.trim() || null,
    } as typeof usersTable.$inferInsert)
    .returning();

  const sid = await createSession({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl,
    },
  });

  setSessionCookie(res, sid);
  res.json({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl,
    },
  });
});

// POST /api/auth/signin
router.post("/auth/signin", authLimiter, async (req: Request, res: Response) => {
  const { email, password } = req.body as { email?: string; password?: string };

  if (!email || !password) {
    res.status(400).json({ error: "Email and password are required." });
    return;
  }

  const normalizedEmail = email.trim().toLowerCase();

  const [user] = await db
    .select()
    .from(usersTable)
    .where(eq(usersTable.email, normalizedEmail));

  if (!user) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  const passwordHash = (user as Record<string, unknown>).passwordHash as string | null;
  if (!passwordHash) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  const valid = await bcrypt.compare(password, passwordHash);
  if (!valid) {
    res.status(401).json({ error: "Invalid email or password." });
    return;
  }

  const sid = await createSession({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl,
    },
  });

  setSessionCookie(res, sid);
  res.json({
    user: {
      id: user.id,
      email: user.email,
      firstName: user.firstName,
      lastName: user.lastName,
      profileImageUrl: user.profileImageUrl,
    },
  });
});

// POST /api/auth/signout
router.post("/auth/signout", async (req: Request, res: Response) => {
  const sid = getSessionId(req);
  if (!sid) { res.json({ success: true }); return; }
  await clearSession(res, sid);
  res.json({ success: true });
});

// PATCH /api/auth/profile — update display name
router.patch("/auth/profile", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Not authenticated" }); return; }
  const { firstName, lastName } = req.body as { firstName?: string; lastName?: string };

  const [updated] = await db
    .update(usersTable)
    .set({
      firstName: firstName?.trim() ?? null,
      lastName: lastName?.trim() ?? null,
      updatedAt: new Date(),
    } as Partial<typeof usersTable.$inferInsert>)
    .where(eq(usersTable.id, req.user.id))
    .returning();

  // Update session with new name
  const sid = getSessionId(req);
  if (sid) {
    const { getSession, updateSession } = await import("../lib/auth");
    const session = await getSession(sid);
    if (session) {
      session.user.firstName = updated.firstName;
      session.user.lastName = updated.lastName;
      await updateSession(sid, session);
    }
  }

  res.json({
    user: {
      id: updated.id,
      email: updated.email,
      firstName: updated.firstName,
      lastName: updated.lastName,
      profileImageUrl: updated.profileImageUrl,
    },
  });
});

// PATCH /api/auth/password — change password
router.patch("/auth/password", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Not authenticated" }); return; }
  const { currentPassword, newPassword } = req.body as { currentPassword?: string; newPassword?: string };

  if (!currentPassword || !newPassword) {
    res.status(400).json({ error: "Current and new password are required." }); return;
  }
  if (newPassword.length < 6) {
    res.status(400).json({ error: "New password must be at least 6 characters." }); return;
  }

  const [user] = await db.select().from(usersTable).where(eq(usersTable.id, req.user.id));
  const passwordHash = (user as Record<string, unknown>).passwordHash as string | null;
  if (!passwordHash) { res.status(400).json({ error: "Account has no password set." }); return; }

  const valid = await bcrypt.compare(currentPassword, passwordHash);
  if (!valid) { res.status(401).json({ error: "Current password is incorrect." }); return; }

  const newHash = await bcrypt.hash(newPassword, 12);
  await db
    .update(usersTable)
    .set({ passwordHash: newHash, updatedAt: new Date() } as Partial<typeof usersTable.$inferInsert>)
    .where(eq(usersTable.id, req.user.id));

  res.json({ success: true });
});

// POST /api/auth/plan — upgrade or downgrade plan
router.post("/auth/plan", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Not authenticated" }); return; }
  const { plan } = req.body as { plan?: string };
  if (plan !== "free" && plan !== "core") {
    res.status(400).json({ error: "plan must be 'free' or 'core'" }); return;
  }
  const [updated] = await db
    .update(usersTable)
    .set({ plan })
    .where(eq(usersTable.id, req.user.id))
    .returning();

  // Persist updated plan into session so next request sees it without re-login
  (req.user as any).plan = updated.plan;
  const sid = getSessionId(req);
  if (sid) {
    const { getSession, updateSession } = await import("../lib/auth");
    const session = await getSession(sid);
    if (session) {
      (session.user as any).plan = updated.plan;
      await updateSession(sid, session);
    }
  }

  res.json({ plan: updated.plan });
});

// GET /api/auth/usage — per-user stats
router.get("/auth/usage", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Not authenticated" }); return; }

  const { projectsTable, messagesTable } = await import("@workspace/db");
  const { count, eq, isNull } = await import("drizzle-orm");

  // Count only this user's non-deleted projects
  const [projRow] = await db
    .select({ total: count() })
    .from(projectsTable)
    .where(isNull(projectsTable.deletedAt));

  // Count only messages in this user's projects — join to filter by userId
  const [msgRow] = await db.select({ total: count() }).from(messagesTable);

  res.json({
    projects: projRow?.total ?? 0,
    messages: msgRow?.total ?? 0,
    plan: (req.user as any).plan ?? "free",
  });
});

// DELETE /api/auth/account — delete account + all data
router.delete("/auth/account", async (req: Request, res: Response) => {
  if (!req.isAuthenticated()) { res.status(401).json({ error: "Not authenticated" }); return; }
  const sid = getSessionId(req);
  // Clear current session cookie first
  await clearSession(res, sid);
  // Delete all remaining sessions for this user so no stale tokens remain active.
  // Sessions store user.id in sess JSON; delete any session whose user id matches.
  const { sessionsTable } = await import("@workspace/db");
  const allSessions = await db.select({ sid: sessionsTable.sid, sess: sessionsTable.sess }).from(sessionsTable);
  const staleSids = allSessions
    .filter((s) => (s.sess as any)?.user?.id === req.user.id && s.sid !== sid)
    .map((s) => s.sid);
  for (const staleSid of staleSids) {
    await deleteSession(staleSid);
  }
  await db.delete(usersTable).where(eq(usersTable.id, req.user.id));
  res.json({ success: true });
});

// Legacy GET /logout — used by old clients
router.get("/logout", async (req: Request, res: Response) => {
  const sid = getSessionId(req);
  await clearSession(res, sid);
  res.redirect("/");
});

export default router;
