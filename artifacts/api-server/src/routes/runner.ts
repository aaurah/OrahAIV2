import { Router, type Request, type Response } from "express";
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

async function writeFiles(projectId: number, outDir: string) {
  const files = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId));
  const root = findProjectRoot(files);

  for (const f of files) {
    let rel = f.path;
    if (root && rel.startsWith(root)) rel = rel.slice(root.length);
    const abs = nodePath.join(outDir, rel);
    await fs.mkdir(nodePath.dirname(abs), { recursive: true });
    await fs.writeFile(abs, f.content ?? "", "utf-8");
  }
  return files;
}

function detectCmd(pkg: any): string {
  const s = pkg?.scripts ?? {};
  const name = s.dev ? "dev" : s.start ? "start" : s.serve ? "serve" : null;
  if (!name) return "npm start";
  return `npm run ${name}`;
}

/** Rewrite HTML to inject <base> so relative URLs resolve through our proxy */
function injectBase(html: string, base: string): string {
  const tag = `<base href="${base}">`;
  if (html.includes("<head>")) return html.replace("<head>", `<head>${tag}`);
  if (html.includes("<head ")) return html.replace(/<head[^>]*>/, m => m + tag);
  return tag + html;
}

// ── POST /api/projects/:id/run ────────────────────────────────────────────────
router.post("/projects/:id/run", async (req, res) => {
  const projectId = parseInt(req.params.id);

  // Kill existing runner
  const old = runners.get(projectId);
  if (old) {
    old.proc?.kill("SIGKILL");
    try { await fs.rm(old.dir, { recursive: true, force: true }); } catch {}
    runners.delete(projectId);
  }

  const port = allocPort();
  const dir = `/tmp/orahrun_${projectId}_${Date.now()}`;
  const state: RunState = { status: "installing", port, proc: null, logs: [], sseClients: [], dir };
  runners.set(projectId, state);

  res.json({ status: "installing", port });

  // Async runner lifecycle
  (async () => {
    try {
      await fs.mkdir(dir, { recursive: true });
      pushLog(state, "📂 Writing project files…");
      await writeFiles(projectId, dir);
      pushLog(state, `✅ Files ready at ${dir}`);

      // Detect start command
      let devCmd = "npm run dev";
      try {
        const raw = await fs.readFile(nodePath.join(dir, "package.json"), "utf-8");
        devCmd = detectCmd(JSON.parse(raw));
      } catch { /* no package.json */ }

      // ── npm install ──────────────────────────────────────────────────────────
      pushLog(state, "📦 Running npm install…");
      broadcast(state, { type: "status", status: "installing" });

      await new Promise<void>((resolve, reject) => {
        const proc = spawn("npm", ["install", "--prefer-offline", "--no-audit", "--no-fund", "--legacy-peer-deps"], {
          cwd: dir,
          env: { ...process.env, NODE_ENV: "development" },
          shell: false,
        });
        proc.stdout.on("data", (d: Buffer) => pushLog(state, d.toString().trimEnd()));
        proc.stderr.on("data", (d: Buffer) => pushLog(state, d.toString().trimEnd()));
        proc.on("close", code =>
          code === 0 ? resolve() : reject(new Error(`npm install exited ${code}`))
        );
      });

      // ── Start dev server ─────────────────────────────────────────────────────
      pushLog(state, `🚀 Starting: ${devCmd}`);
      state.status = "starting";
      broadcast(state, { type: "status", status: "starting" });

      const proc = spawn(devCmd, {
        cwd: dir,
        env: {
          ...process.env,
          NODE_ENV: "development",
          PORT: String(port),
          HOST: "0.0.0.0",
          VITE_PORT: String(port),
          BROWSER: "none",
        },
        shell: true,
      });
      state.proc = proc;

      proc.stdout.on("data", (d: Buffer) => {
        const text = d.toString().trimEnd();
        pushLog(state, text);
        if (state.status === "starting") {
          const lower = text.toLowerCase();
          if (lower.includes("localhost") || lower.includes("ready") || lower.includes("local:") || lower.includes(String(port))) {
            state.status = "running";
            broadcast(state, { type: "status", status: "running", port });
          }
        }
      });

      proc.stderr.on("data", (d: Buffer) => {
        const text = d.toString().trimEnd();
        pushLog(state, text);
        // Vite logs to stderr too
        if (state.status === "starting" && text.toLowerCase().includes("local:")) {
          state.status = "running";
          broadcast(state, { type: "status", status: "running", port });
        }
      });

      proc.on("close", code => {
        pushLog(state, `⏹ Process exited (${code})`);
        state.status = code === 0 ? "stopped" : "error";
        broadcast(state, { type: "status", status: state.status });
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
  const state = runners.get(parseInt(req.params.id));
  if (!state) return res.json({ status: "idle" });
  res.json({ status: state.status, port: state.port, error: state.error });
});

// ── GET /api/projects/:id/run/logs (SSE) ─────────────────────────────────────
router.get("/projects/:id/run/logs", (req, res) => {
  const projectId = parseInt(req.params.id);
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
  const projectId = parseInt(req.params.id);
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
  const state = runners.get(projectId);

  if (!state || state.status !== "running") {
    return res.status(503).send("Project not running");
  }

  const qs = req.url.includes("?") ? req.url.slice(req.url.indexOf("?")) : "";
  const target = (urlPath || "/") + qs;

  const opts: http.RequestOptions = {
    hostname: "127.0.0.1",
    port: state.port,
    path: target,
    method: req.method,
    headers: { ...req.headers, host: `localhost:${state.port}` },
  };

  const proxyReq = http.request(opts, proxyRes => {
    const ct = (proxyRes.headers["content-type"] ?? "").toLowerCase();
    const isHtml = ct.includes("text/html");

    const headers = { ...proxyRes.headers };
    delete headers["content-length"]; // may change after injection

    res.writeHead(proxyRes.statusCode ?? 200, headers);

    if (isHtml) {
      const chunks: Buffer[] = [];
      proxyRes.on("data", c => chunks.push(c));
      proxyRes.on("end", () => {
        const base = `/api/projects/${projectId}/run/proxy/`;
        const html = injectBase(Buffer.concat(chunks).toString("utf-8"), base);
        res.end(html);
      });
    } else {
      proxyRes.pipe(res, { end: true });
    }
  });

  proxyReq.on("error", err => {
    if (!res.headersSent) res.status(502).send(`Proxy error: ${err.message}`);
  });

  req.pipe(proxyReq, { end: true });
}

// Use middleware-style routing so Express doesn't choke on wildcard paths
router.use("/projects/:id/run/proxy", (req, res) => {
  // req.url here is the remainder after the mount point (e.g. "/src/main.tsx")
  doProxy(req, res as Response, req.url || "/");
});

export default router;
