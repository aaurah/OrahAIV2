import crypto from "crypto";
import { type Request, type Response } from "express";
import { db, sessionsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import type { AuthUser } from "@workspace/api-zod";

export const SESSION_COOKIE = "sid";
export const SESSION_TTL = 7 * 24 * 60 * 60 * 1000; // 7 days

export interface SessionData {
  user: AuthUser;
}

// In-process session cache to avoid a DB round-trip on every request.
// TTL is intentionally short (30 s) so plan/profile changes propagate quickly.
const SESSION_CACHE_TTL = 30_000;
const sessionCache = new Map<string, { data: SessionData; expiresAt: number }>();

function cacheSet(sid: string, data: SessionData) {
  sessionCache.set(sid, { data, expiresAt: Date.now() + SESSION_CACHE_TTL });
}

function cacheDel(sid: string) {
  sessionCache.delete(sid);
}

export async function createSession(data: SessionData): Promise<string> {
  const sid = crypto.randomBytes(32).toString("hex");
  await db.insert(sessionsTable).values({
    sid,
    sess: data as unknown as Record<string, unknown>,
    expire: new Date(Date.now() + SESSION_TTL),
  });
  cacheSet(sid, data);
  return sid;
}

export async function getSession(sid: string): Promise<SessionData | null> {
  const cached = sessionCache.get(sid);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const [row] = await db
    .select()
    .from(sessionsTable)
    .where(eq(sessionsTable.sid, sid));

  if (!row || row.expire < new Date()) {
    if (row) await deleteSession(sid);
    return null;
  }

  const data = row.sess as unknown as SessionData;
  cacheSet(sid, data);
  return data;
}

export async function updateSession(sid: string, data: SessionData): Promise<void> {
  cacheDel(sid);
  await db
    .update(sessionsTable)
    .set({
      sess: data as unknown as Record<string, unknown>,
      expire: new Date(Date.now() + SESSION_TTL),
    })
    .where(eq(sessionsTable.sid, sid));
  cacheSet(sid, data);
}

export async function deleteSession(sid: string): Promise<void> {
  cacheDel(sid);
  await db.delete(sessionsTable).where(eq(sessionsTable.sid, sid));
}

export async function clearSession(res: Response, sid?: string): Promise<void> {
  if (sid) await deleteSession(sid);
  res.clearCookie(SESSION_COOKIE, { path: "/" });
}

export function getSessionId(req: Request): string | undefined {
  const authHeader = req.headers["authorization"];
  if (authHeader?.startsWith("Bearer ")) return authHeader.slice(7);
  return req.cookies?.[SESSION_COOKIE];
}
