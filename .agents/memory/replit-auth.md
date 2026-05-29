---
name: Replit Auth setup
description: Full Replit OIDC auth wired into OrahAI — key decisions and gotchas.
---

## What was built

Full Replit Auth (OIDC + PKCE) wired end-to-end:

- `lib/db/src/schema/users.ts` — replaced serial int id with varchar (Replit OIDC sub claim is a string UUID)
- `lib/db/src/schema/sessions.ts` — new sessions table (sid VARCHAR PK, sess JSONB, expire TIMESTAMP)
- `lib/db/src/schema/index.ts` — exports both users and sessions
- `artifacts/api-server/src/lib/auth.ts` — session CRUD + OIDC config
- `artifacts/api-server/src/middlewares/authMiddleware.ts` — loads user from session on every request
- `artifacts/api-server/src/routes/auth.ts` — /auth/user, /login, /callback, /logout, /mobile-auth/*
- `lib/replit-auth-web/` — useAuth() hook for frontend (login/logout/user/isLoading/isAuthenticated)
- `artifacts/orah-ai/src/App.tsx` — AuthGate component wraps all routes

## DB schema applied manually

`drizzle-kit push` requires a TTY for conflict resolution when renaming the users table. Applied the schema directly via SQL instead of `drizzle-kit push`.

**Why:** The old users table (serial id, username, email) conflicts with the auth schema (varchar id, firstName, lastName, profileImageUrl). Drizzle asks user to resolve interactively which doesn't work in CI/agent environments.

**How to apply:** Use `executeSql` (code_execution) to run DROP + CREATE directly, or use `drizzle-kit push-force` with a real TTY.

## Key constraints

- `openid-client` v6 is used (functional API, not class-based v5 `new Issuer()` pattern)
- CORS must be `cors({ credentials: true, origin: true })` for cookie-based auth
- `cookieParser()` must be mounted before `authMiddleware`
- `lib/replit-auth-web/tsconfig.json` needs `"types": ["vite/client"]` for `import.meta.env`
- `lib/replit-auth-web/package.json` needs `"vite": "catalog:"` in devDependencies
- Do NOT use generated API client for auth — always use `@workspace/replit-auth-web`
- Do NOT show "Replit" in user-facing UI text — use "Sign in" / "Sign out"
