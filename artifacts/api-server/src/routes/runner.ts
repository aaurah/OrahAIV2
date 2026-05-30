import { Router, type Request, type Response } from "express";
// Separate router mounted at /preview (not /api) so Vite projects whose
// vite.config.ts proxies /api/* to a backend don't intercept their own preview.
export const previewRouter = Router({ mergeParams: true });
import { db } from "@workspace/db";
import { filesTable, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import * as nodePath from "node:path";
import * as fs from "node:fs/promises";
import { spawn, type ChildProcess } from "node:child_process";
import * as http from "node:http";

const router = Router();

type RunStatus = "installing" | "starting" | "running" | "error" | "stopped" | "idle";

interface RunState {
  status: RunStatus;
  port: number;
  proc: ChildProcess | null;
  logs: string[];
  sseClients: Response[];
  dir: string;
  error?: string;
  /** True when Vite runs with --base; proxy must forward the full path, not strip the prefix */
  useFullPath?: boolean;
  /** The proxy base path, e.g. /preview/9/ — used by HTML injector */
  proxyBase?: string;
}

const runners = new Map<number, RunState>();
let nextPort = 4200;
function allocPort() { return nextPort++; }

function broadcast(state: RunState, data: object) {
  const msg = `data: ${JSON.stringify(data)}\n\n`;
  state.sseClients = state.sseClients.filter(r => {
    try { (r as any).write(msg); return true; } catch { return false; }
  });
}

function pushLog(state: RunState, text: string) {
  state.logs.push(text);
  if (state.logs.length > 800) state.logs.shift();
  broadcast(state, { type: "log", text });
}

/** Find topmost package.json in file list and return its directory prefix */
function findProjectRoot(files: { name: string; path: string }[]): string {
  let root = "";
  let shallowest = Infinity;
  for (const f of files) {
    if (f.name === "package.json") {
      const parts = f.path.split("/").filter(Boolean);
      if (parts.length < shallowest) {
        shallowest = parts.length;
        root = "/" + parts.slice(0, -1).join("/");
      }
    }
  }
  return root;
}

// Files that must NEVER be written to the runner sandbox — they would cause
// Replit to auto-register the project's files as new OrahAI artifacts/workflows.
const BLOCKED_FILENAMES = new Set(["artifact.toml", ".replit", "replit.nix", ".workflow"]);

async function writeFiles(projectId: number, outDir: string) {
  const files = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId));
  const root = findProjectRoot(files);

  for (const f of files) {
    // Skip files that would cause Replit to register stray artifacts
    const basename = nodePath.basename(f.path);
    if (BLOCKED_FILENAMES.has(basename)) continue;

    let rel = f.path;
    if (root && rel.startsWith(root)) rel = rel.slice(root.length);
    const abs = nodePath.join(outDir, rel);
    await fs.mkdir(nodePath.dirname(abs), { recursive: true });
    await fs.writeFile(abs, f.content ?? "", "utf-8");
  }
  return { files, root };
}

/** Detect which package manager to use based on lock files and .npmrc */
async function detectPM(dir: string): Promise<"pnpm" | "yarn" | "bun" | "npm"> {
  for (const [file, pm] of [
    ["pnpm-lock.yaml", "pnpm"],
    ["yarn.lock", "yarn"],
    ["bun.lockb", "bun"],
  ] as const) {
    try { await fs.access(nodePath.join(dir, file)); return pm; } catch {}
  }
  // Check .npmrc for pnpm hints
  try {
    const rc = await fs.readFile(nodePath.join(dir, ".npmrc"), "utf-8");
    if (rc.includes("shamefully-hoist") || rc.includes("strict-peer-dependencies")) return "pnpm";
  } catch {}
  // Check preinstall script in package.json
  try {
    const pkg = JSON.parse(await fs.readFile(nodePath.join(dir, "package.json"), "utf-8"));
    const pre: string = pkg?.scripts?.preinstall ?? "";
    if (pre.includes("pnpm")) return "pnpm";
  } catch {}
  return "npm";
}

/**
 * Find the best app directory to run.
 * For monorepos: look for packages with a dev/start script.
 * Returns { dir, pkg } of the best candidate.
 */
async function findAppDir(rootDir: string): Promise<{ dir: string; pkg: any }> {
  // Candidate dirs: root first, then sub-dirs up to 2 levels deep
  const candidates: string[] = [rootDir];
  for (const sub1 of await safeReaddir(rootDir)) {
    const d1 = nodePath.join(rootDir, sub1);
    if (await isDir(d1)) {
      candidates.push(d1);
      for (const sub2 of await safeReaddir(d1)) {
        const d2 = nodePath.join(d1, sub2);
        if (await isDir(d2)) candidates.push(d2);
      }
    }
  }

  // Score each dir — strongly prefer frontend apps over backend servers
  let best: { dir: string; pkg: any; score: number } = { dir: rootDir, pkg: {}, score: -1 };
  for (const dir of candidates) {
    const pkgPath = nodePath.join(dir, "package.json");
    let pkg: any;
    try { pkg = JSON.parse(await fs.readFile(pkgPath, "utf-8")); } catch { continue; }

    const s = pkg?.scripts ?? {};
    const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };
    const devScript: string = s.dev ?? "";
    let score = 0;

    // Frontend framework = strong signal
    if (deps.vite) score += 15;
    if (deps.next) score += 15;
    if (deps.nuxt) score += 15;
    if (deps["@sveltejs/kit"]) score += 15;
    if (deps.react) score += 8;
    if (deps.vue) score += 8;

    // Dev script that clearly runs a bundler
    if (devScript.includes("vite")) score += 12;
    if (devScript.includes("next")) score += 12;
    if (devScript.includes("react-scripts")) score += 12;

    // Has a runnable dev script
    if (s.dev) score += 5;
    if (s.start) score += 3;

    // Has public/index.html → definitely a web app
    try { await fs.access(nodePath.join(dir, "index.html")); score += 10; } catch {}
    try { await fs.access(nodePath.join(dir, "public", "index.html")); score += 8; } catch {}

    // Backend penalty — API/server packages
    if (deps.express || deps.fastify || deps.koa || deps.hapi) score -= 12;
    if (devScript.includes("build.mjs") || devScript.includes("tsc") || devScript.includes("esbuild")) score -= 8;

    // Monorepo root usually has no direct frontend code
    if (pkg?.workspaces || pkg?.pnpm?.overrides) score -= 5;

    if (score > best.score) best = { dir, pkg, score };
  }
  return { dir: best.dir, pkg: best.pkg };
}

async function safeReaddir(dir: string): Promise<string[]> {
  try { return await fs.readdir(dir); } catch { return []; }
}
async function isDir(p: string): Promise<boolean> {
  try { return (await fs.stat(p)).isDirectory(); } catch { return false; }
}

/** Returns true if the directory contains any vite.config.* file */
async function isViteProject(dir: string): Promise<boolean> {
  for (const c of ["vite.config.ts","vite.config.js","vite.config.mts","vite.config.mjs","vite.config.cjs"]) {
    try { await fs.access(nodePath.join(dir, c)); return true; } catch {}
  }
  return false;
}

/** Build the dev command for a given package.json and package manager */
function buildDevCmd(pkg: any, pm: string): string {
  const s = pkg?.scripts ?? {};
  const deps = { ...(pkg?.dependencies ?? {}), ...(pkg?.devDependencies ?? {}) };

  for (const name of ["dev", "start", "serve", "preview"]) {
    if (s[name]) return `${pm} run ${name}`;
  }
  // Framework binary fallbacks (no script found)
  if (deps["vite"]) return `${pm === "pnpm" ? "pnpm exec" : "npx"} vite --host 0.0.0.0`;
  if (deps["next"]) return `${pm === "pnpm" ? "pnpm exec" : "npx"} next dev`;
  if (deps["nuxt"]) return `${pm === "pnpm" ? "pnpm exec" : "npx"} nuxt dev`;
  // First script in package.json
  const first = Object.keys(s)[0];
  if (first) return `${pm} run ${first}`;
  return `${pm} start`;
}

/** Rewrite every absolute /path in HTML attrs to go through the proxy prefix */
function rewriteAbsoluteUrls(html: string, pfx: string): string {
  // Matches: src="/...", href="/...", action="/...", url("/..."), url('/...')
  // Does NOT rewrite: full URLs (http/https), protocol-relative (//), data:, #fragments
  // Does NOT double-rewrite paths already starting with the prefix
  return html
    // HTML attributes: src, href, action, content (meta refresh)
    .replace(/((?:src|href|action|content)=["'])(\/[^"']*)/g, (m, attr, path) => {
      if (path.startsWith(pfx) || path.startsWith("//")) return m;
      return attr + pfx + path;
    })
    // CSS url() references
    .replace(/(url\(['"]?)(\/[^)'"\s]*)/g, (m, prefix, path) => {
      if (path.startsWith(pfx) || path.startsWith("//")) return m;
      return prefix + pfx + path;
    });
}

/** Inject router shim so SPA routers initialise at "/" while staying in the proxy */
function injectBase(html: string, base: string): string {
  const pfx = base.replace(/\/$/, ""); // e.g. /api/projects/7/run/proxy

  // 1. Rewrite ALL absolute /paths in HTML so <script src="/@vite/client"> etc.
  //    go through the proxy rather than the host server (which would serve OrahAI)
  html = rewriteAbsoluteUrls(html, pfx);

  // 2. Runtime shims injected into <head>:
  //    a. Patch Location.prototype.pathname → SPA router sees "/" not "/api/…/proxy/"
  //    b. Wrap pushState/replaceState → client-side navigation stays inside the proxy
  //    c. Patch fetch/XHR to prepend proxy prefix to absolute /paths so runtime API
  //       calls (e.g. /api/...) also go through the proxy
  const script =
    `<script>(function(){` +
    `var pfx=${JSON.stringify(pfx)};` +
    // Patch pathname getter
    `try{var d=Object.getOwnPropertyDescriptor(Location.prototype,"pathname");` +
    `if(d&&d.get){Object.defineProperty(Location.prototype,"pathname",{` +
    `get:function(){var p=d.get.call(this);return p.startsWith(pfx)?p.slice(pfx.length)||"/":p;},` +
    `configurable:true});}}catch(e){}` +
    // Wrap history
    `var _pu=history.pushState.bind(history),_re=history.replaceState.bind(history);` +
    `function fixU(u){if(typeof u==="string"&&u.startsWith("/")&&!u.startsWith(pfx)&&!u.startsWith("//"))return pfx+u;return u;}` +
    `history.pushState=function(s,t,u){return _pu(s,t,fixU(u));};` +
    `history.replaceState=function(s,t,u){return _re(s,t,fixU(u));};` +
    // Patch fetch so runtime /api calls also route through proxy
    `var _f=window.fetch;window.fetch=function(r,o){` +
    `if(typeof r==="string"&&r.startsWith("/")&&!r.startsWith(pfx)&&!r.startsWith("//"))r=pfx+r;` +
    `return _f.call(this,r,o);};` +
    // Patch XMLHttpRequest.open
    `var _xo=XMLHttpRequest.prototype.open;` +
    `XMLHttpRequest.prototype.open=function(m,u){` +
    `if(typeof u==="string"&&u.startsWith("/")&&!u.startsWith(pfx)&&!u.startsWith("//"))u=pfx+u;` +
    `return _xo.apply(this,arguments);};` +
    `})();</script>`;

  if (html.includes("<head>")) return html.replace("<head>", `<head>${script}`);
  if (html.includes("<head ")) return html.replace(/<head[^>]*>/, m => m + script);
  return script + html;
}

// ── POST /api/projects/:id/run ────────────────────────────────────────────────
router.post("/projects/:id/run", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });

  // Kill existing runner
  const old = runners.get(projectId);
  if (old) {
    old.proc?.kill("SIGKILL");
    try { await fs.rm(old.dir, { recursive: true, force: true }); } catch {}
    runners.delete(projectId);
  }

  const port = allocPort();
  // Use workspace dir (same filesystem as pnpm store) so pnpm uses hardlinks, not copies.
  // Reusing the same dir per project also lets pnpm skip unchanged packages on re-runs.
  const dir = `/home/runner/workspace/.orahrun/${projectId}`;
  const state: RunState = { status: "installing", port, proc: null, logs: [], sseClients: [], dir };
  runners.set(projectId, state);

  res.json({ status: "installing", port });

  // Async runner lifecycle
  (async () => {
    const lastLines: string[] = [];
    function pushAndCapture(text: string) {
      pushLog(state, text);
      lastLines.push(text);
      if (lastLines.length > 30) lastLines.shift();
    }

    try {
      await fs.mkdir(dir, { recursive: true });
      pushLog(state, "📂 Writing project files…");
      await writeFiles(projectId, dir);
      pushLog(state, `✅ Files ready at ${dir}`);

      // ── Static app shortcut (no package.json) ───────────────────────────────
      // AI-generated apps (pure HTML/CSS/JS) have no package.json.
      // Running npm/pnpm install on them fails because they inherit the OrahAI
      // workspace config. Instead, serve them with a tiny inline Node.js server.
      const hasPkg = await fs.access(nodePath.join(dir, "package.json")).then(() => true).catch(() => false);
      if (!hasPkg) {
        pushLog(state, "⚡ No package.json — serving as static site");
        const serverScript = `
const http = require('http');
const fs = require('fs');
const path = require('path');
const ROOT = __dirname;
const PORT = ${port};
const MIME = {
  '.html':'text/html','.htm':'text/html','.css':'text/css',
  '.js':'text/javascript','.mjs':'text/javascript','.cjs':'text/javascript',
  '.json':'application/json','.svg':'image/svg+xml','.png':'image/png',
  '.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif',
  '.ico':'image/x-icon','.woff':'font/woff','.woff2':'font/woff2',
  '.ttf':'font/ttf','.mp4':'video/mp4','.webm':'video/webm',
};
http.createServer((req, res) => {
  let url = req.url.split('?')[0];
  if (url === '/' || url === '') url = '/index.html';
  // Strip any base-path prefix that may be injected
  const file = path.join(ROOT, url);
  if (!file.startsWith(ROOT)) { res.writeHead(403); res.end('Forbidden'); return; }
  const ext = path.extname(file).toLowerCase();
  try {
    const data = fs.readFileSync(file);
    res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream', 'Access-Control-Allow-Origin': '*', 'Cache-Control': 'no-store' });
    res.end(data);
  } catch {
    try {
      const data = fs.readFileSync(path.join(ROOT, 'index.html'));
      res.writeHead(200, { 'Content-Type': 'text/html', 'Access-Control-Allow-Origin': '*' });
      res.end(data);
    } catch { res.writeHead(404); res.end('Not found'); }
  }
}).listen(PORT, '0.0.0.0', () => {
  console.log('  ➜  Local:   http://localhost:' + PORT + '/');
  console.log('✅ Static server ready');
});
`;
        await fs.writeFile(nodePath.join(dir, "_orahserve.js"), serverScript);

        // Mark state before spawning so proxy knows this is a simple server (no base rewriting)
        state.useFullPath = false;
        state.proxyBase = undefined;

        broadcast(state, { type: "status", status: "starting" });
        state.status = "starting";

        const proc = spawn("node", ["_orahserve.js"], {
          cwd: dir,
          env: { PATH: process.env.PATH ?? "", HOME: process.env.HOME ?? "", NODE_ENV: "development" },
          shell: false,
        });
        state.proc = proc;
        proc.stdout.on("data", (d: Buffer) => {
          const text = d.toString().trimEnd();
          pushLog(state, text);
          if (state.status === "starting" && (text.includes("ready") || text.includes("Local:"))) {
            state.status = "running";
            broadcast(state, { type: "status", status: "running", port });
          }
        });
        proc.stderr.on("data", (d: Buffer) => pushLog(state, d.toString().trimEnd()));
        proc.on("close", (code) => {
          const isError = code !== 0 && state.status !== "stopped";
          state.status = isError ? "error" : "stopped";
          broadcast(state, { type: "status", status: state.status });
          state.sseClients.forEach(c => { try { c.end(); } catch {} });
          state.sseClients = [];
          runners.delete(projectId);
          // Clean up sandbox dir on normal stop
          if (!isError) fs.rm(state.dir, { recursive: true, force: true }).catch(() => {});
        });
        return; // Skip the rest of the runner (install, vite, etc.)
      }

      // ── Detect package manager ──────────────────────────────────────────────
      const pm = await detectPM(dir);
      pushLog(state, `🔍 Package manager: ${pm}`);

      // ── Isolate from OrahAI's pnpm workspace ────────────────────────────────
      // pnpm traverses up the filesystem to find a workspace root. Without this,
      // it finds /home/runner/workspace/pnpm-workspace.yaml and installs ALL 14
      // OrahAI packages instead of just the user's project.
      if (pm === "pnpm") {
        const workspaceFile = nodePath.join(dir, "pnpm-workspace.yaml");
        const hasWorkspace = await fs.access(workspaceFile).then(() => true).catch(() => false);
        if (!hasWorkspace) {
          await fs.writeFile(workspaceFile, "# Isolate from parent workspace\npackages:\n  - '.'\n");
          pushLog(state, "🔒 Isolated from parent pnpm workspace");
        }
      }

      // ── Install ─────────────────────────────────────────────────────────────
      const installArgs: Record<string, string[]> = {
        pnpm: ["install", "--prefer-offline", "--no-frozen-lockfile"],
        yarn: ["install", "--prefer-offline"],
        bun:  ["install"],
        npm:  ["install", "--prefer-offline", "--no-audit", "--no-fund", "--legacy-peer-deps"],
      };

      pushLog(state, `📦 Running ${pm} install…`);
      broadcast(state, { type: "status", status: "installing" });

      await new Promise<void>((resolve, reject) => {
        const proc = spawn(pm, installArgs[pm], {
          cwd: dir,
          env: {
            PATH: process.env.PATH ?? "",
            HOME: process.env.HOME ?? "",
            npm_config_cache: process.env.npm_config_cache ?? "",
            PNPM_HOME: process.env.PNPM_HOME ?? "",
            NODE_ENV: "development",
            npm_config_user_agent: `${pm}/0.0.0`,
          },
          shell: false,
        });
        proc.stdout.on("data", (d: Buffer) => pushAndCapture(d.toString().trimEnd()));
        proc.stderr.on("data", (d: Buffer) => pushAndCapture(d.toString().trimEnd()));
        proc.on("close", code => {
          if (code === 0) resolve();
          else reject(new Error(`${pm} install failed (exit ${code})\n${lastLines.slice(-5).join("\n")}`));
        });
      });

      // ── Find the best runnable sub-package ──────────────────────────────────
      const { dir: appDir, pkg: appPkg } = await findAppDir(dir);
      const isMonorepo = appDir !== dir;
      if (isMonorepo) pushLog(state, `📦 App dir: ${nodePath.relative(dir, appDir)}`);

      // If it's a sub-package, install its deps separately
      if (isMonorepo) {
        pushLog(state, `📦 Installing sub-package deps…`);
        await new Promise<void>((resolve) => {
          const p = spawn(pm, installArgs[pm], {
            cwd: appDir,
            env: {
              PATH: process.env.PATH ?? "",
              HOME: process.env.HOME ?? "",
              npm_config_cache: process.env.npm_config_cache ?? "",
              PNPM_HOME: process.env.PNPM_HOME ?? "",
              NODE_ENV: "development",
            },
            shell: false,
          });
          p.stdout.on("data", (d: Buffer) => pushLog(state, d.toString().trimEnd()));
          p.stderr.on("data", (d: Buffer) => pushLog(state, d.toString().trimEnd()));
          p.on("close", () => resolve()); // don't fail — best effort
        });
      }

      // Use /preview/:id/ so the base path does NOT start with /api —
      // otherwise Vite projects that proxy /api/* to a backend intercept
      // their own preview requests and create a loop.
      const proxyBase = `/api/preview/${projectId}/`;
      const exec = pm === "pnpm" ? "pnpm exec" : "npx";

      // Prefer running Vite directly with --base so all asset/import paths are
      // already prefixed — no HTML/JS rewriting needed in the proxy.
      let devCmd: string;
      const vite = await isViteProject(appDir);
      if (vite) {
        devCmd = `${exec} vite --host 0.0.0.0 --port ${port} --strictPort --base ${proxyBase}`;
        // Vite with --base expects full paths; proxy must NOT strip the prefix
        state.useFullPath = true;
        state.proxyBase = proxyBase;
        pushLog(state, `🎯 Vite detected — launching with --base ${proxyBase}`);
      } else {
        devCmd = buildDevCmd(appPkg, pm);
      }

      // ── Start dev server ─────────────────────────────────────────────────────
      pushLog(state, `🚀 Starting: ${devCmd}`);
      state.status = "starting";
      broadcast(state, { type: "status", status: "starting" });

      const proc = spawn(devCmd, {
        cwd: appDir,
        env: {
          PATH: process.env.PATH ?? "",
          HOME: process.env.HOME ?? "",
          npm_config_cache: process.env.npm_config_cache ?? "",
          PNPM_HOME: process.env.PNPM_HOME ?? "",
          NODE_ENV: "development",
          PORT: String(port),
          HOST: "0.0.0.0",
          VITE_PORT: String(port),
          BROWSER: "none",
          OPEN: "false",
        },
        shell: true,
      });
      state.proc = proc;

      function checkReady(text: string) {
        if (state.status !== "starting") return;
        const lower = text.toLowerCase();
        if (
          lower.includes("localhost") ||
          lower.includes("local:") ||
          lower.includes("ready") ||
          lower.includes("listening") ||
          lower.includes(String(port))
        ) {
          state.status = "running";
          broadcast(state, { type: "status", status: "running", port });
        }
      }

      proc.stdout.on("data", (d: Buffer) => {
        const text = d.toString().trimEnd();
        pushAndCapture(text);
        checkReady(text);
      });

      proc.stderr.on("data", (d: Buffer) => {
        const text = d.toString().trimEnd();
        pushAndCapture(text);
        checkReady(text); // Vite + Next print to stderr
      });

      proc.on("close", code => {
        const msg = `⏹ Process exited (${code})`;
        pushLog(state, msg);
        if (code !== 0 && state.status !== "running") {
          const detail = lastLines.slice(-6).join("\n");
          state.error = detail || `Exit code ${code}`;
          state.status = "error";
          broadcast(state, { type: "status", status: "error", error: state.error });
        } else {
          state.status = code === 0 ? "stopped" : "error";
          broadcast(state, { type: "status", status: state.status });
        }
        state.proc = null;
      });

    } catch (err: any) {
      state.status = "error";
      state.error = err.message;
      pushLog(state, `❌ ${err.message}`);
      broadcast(state, { type: "status", status: "error", error: err.message });
    }
  })();
});

// ── GET /api/projects/:id/run/status ─────────────────────────────────────────
router.get("/projects/:id/run/status", (req, res) => {
  const id = parseInt(req.params.id);
  if (isNaN(id)) return res.status(400).json({ error: "Invalid project id" });
  const state = runners.get(id);
  if (!state) return res.json({ status: "idle" });
  res.json({ status: state.status, port: state.port, error: state.error });
});

// ── GET /api/projects/:id/run/logs (SSE) ─────────────────────────────────────
router.get("/projects/:id/run/logs", (req, res) => {
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) { res.status(400).json({ error: "Invalid project id" }); return; }
  const state = runners.get(projectId);

  res.setHeader("Content-Type", "text/event-stream");
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("Connection", "keep-alive");
  res.flushHeaders();

  if (!state) {
    res.write(`data: ${JSON.stringify({ type: "status", status: "idle" })}\n\n`);
    return res.end();
  }

  for (const line of state.logs) {
    res.write(`data: ${JSON.stringify({ type: "log", text: line })}\n\n`);
  }
  res.write(`data: ${JSON.stringify({ type: "status", status: state.status, port: state.port })}\n\n`);

  state.sseClients.push(res as Response);
  req.on("close", () => {
    state.sseClients = state.sseClients.filter(r => r !== res);
  });
});

// ── DELETE /api/projects/:id/run ─────────────────────────────────────────────
router.delete("/projects/:id/run", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  const state = runners.get(projectId);
  if (!state) return res.json({ status: "idle" });

  state.proc?.kill("SIGKILL");
  try { await fs.rm(state.dir, { recursive: true, force: true }); } catch {}
  runners.delete(projectId);
  res.json({ status: "stopped" });
});

// ── ALL /api/projects/:id/run/proxy/* — HTTP proxy ───────────────────────────
function doProxy(req: Request, res: Response, urlPath: string) {
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).send("Invalid project id");
  const state = runners.get(projectId);

  if (!state || state.status !== "running") {
    return res.status(503).send("Project not running");
  }

  // Vite with --base expects the FULL path (including /api/projects/:id/run/proxy/...)
  // because it responds at the base path and redirects bare "/" to it.
  // Non-Vite projects get the stripped path (just the part after /proxy/).
  const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const target = state.useFullPath
    ? (req.originalUrl || urlPath || "/")
    : (urlPath || "/") + qs;

  const opts: http.RequestOptions = {
    hostname: "127.0.0.1",
    port: state.port,
    path: target,
    method: req.method,
    headers: { ...req.headers, host: `localhost:${state.port}` },
  };

  const proxyReq = http.request(opts, proxyRes => {
    proxyReq.setTimeout(0); // clear timeout once connected
    const ct = (proxyRes.headers["content-type"] ?? "").toLowerCase();
    const isHtml = ct.includes("text/html");

    const headers = { ...proxyRes.headers };
    delete headers["content-length"]; // may change after injection

    res.writeHead(proxyRes.statusCode ?? 200, headers);

    if (isHtml) {
      const chunks: Buffer[] = [];
      proxyRes.on("data", c => chunks.push(c));
      proxyRes.on("end", () => {
        const base = state.proxyBase ?? `/api/preview/${projectId}/`;
        const html = injectBase(Buffer.concat(chunks).toString("utf-8"), base);
        res.end(html);
      });
    } else {
      proxyRes.pipe(res, { end: true });
    }
  });

  // 25s timeout — Vite can be slow on first compile for large projects
  proxyReq.setTimeout(25000, () => {
    proxyReq.destroy();
    if (!res.headersSent) {
      res.status(504).json({ error: "timeout", message: "Vite is still warming up — please wait a moment and retry." });
    }
  });

  proxyReq.on("error", err => {
    if (!res.headersSent) res.status(502).json({ error: "proxy_error", message: err.message });
  });

  req.pipe(proxyReq, { end: true });
}

// Legacy /api route kept for compatibility (e.g. status/logs polling)
// Actual preview proxy lives at /preview/:id (see previewRouter export above)
router.use("/projects/:id/run/proxy", (req, res) => {
  doProxy(req, res as Response, req.url || "/");
});

// /api/preview/:id/* — main preview proxy (under /api so Replit routes to this server)
previewRouter.use("/:id", (req, res) => {
  doProxy(req, res as Response, req.url || "/");
});

export default router;
