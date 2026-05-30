import { Router } from "express";
import { db } from "@workspace/db";
import { filesTable, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

function escHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Framework/compiled-project indicators
const FRAMEWORK_FILES = new Set(["vite.config.ts","vite.config.js","next.config.js","next.config.ts","nuxt.config.ts","svelte.config.js","remix.config.js","angular.json","webpack.config.js","rollup.config.js","hardhat.config.js","hardhat.config.ts","foundry.toml","truffle-config.js"]);
const FRAMEWORK_DEPS = ["react","vue","svelte","angular","next","nuxt","remix","vite","webpack","ethers","hardhat","wagmi","@tanstack"];

function detectFramework(files: { name: string; content: string }[]): string | null {
  // Check for framework config files
  for (const f of files) {
    if (FRAMEWORK_FILES.has(f.name)) return f.name.replace(/\.(ts|js)$/, "");
  }
  // Check package.json deps
  const pkg = files.find(f => f.name === "package.json");
  if (pkg) {
    try {
      const json = JSON.parse(pkg.content);
      const deps = { ...json.dependencies, ...json.devDependencies };
      for (const dep of FRAMEWORK_DEPS) {
        if (deps[dep]) return dep;
      }
    } catch { /* ignore */ }
  }
  return null;
}

function isPreviewable(files: { name: string }[]): boolean {
  return files.some(f => f.name === "index.html" || f.name.endsWith(".html"));
}

const MIME: Record<string, string> = {
  js: "text/javascript", mjs: "text/javascript",
  css: "text/css",
  html: "text/html", htm: "text/html",
  json: "application/json",
  svg: "image/svg+xml",
  txt: "text/plain",
};
function mime(name: string) {
  return MIME[name.split(".").pop()?.toLowerCase() ?? ""] ?? "text/plain";
}

/** Serve a "compiled project" info screen */
function compiledProjectHtml(name: string, framework: string, fileCount: number, topFiles: string[]): string {
  const fileList = topFiles.slice(0, 8).map(f =>
    `<div class="file"><span class="dot">›</span>${f}</div>`
  ).join("");
  return `<!DOCTYPE html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>
*{box-sizing:border-box;margin:0;padding:0}
body{background:#0a0a0c;color:#e5e7eb;font-family:'SF Mono',monospace;min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:1.5rem;text-align:center}
.badge{background:rgba(74,222,128,.15);color:#4ade80;border:1px solid rgba(74,222,128,.35);padding:.25rem .75rem;border-radius:2rem;font-size:.7rem;letter-spacing:.08em;text-transform:uppercase;margin-bottom:1.25rem;display:inline-block}
h1{font-size:1.15rem;font-weight:700;color:#fff;margin-bottom:.35rem}
.sub{font-size:.75rem;color:rgba(255,255,255,.4);margin-bottom:1.25rem}
.card{background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.08);border-radius:.75rem;padding:1rem 1.25rem;width:100%;max-width:320px;text-align:left;margin-bottom:1.25rem}
.card-title{font-size:.65rem;color:rgba(74,222,128,.7);text-transform:uppercase;letter-spacing:.1em;margin-bottom:.6rem}
.file{font-size:.72rem;color:rgba(255,255,255,.55);padding:.2rem 0;display:flex;align-items:center;gap:.4rem}
.dot{color:#4ade80;opacity:.6}
.run-btn{display:flex;align-items:center;justify-content:center;gap:.55rem;width:100%;max-width:320px;padding:.85rem 1.5rem;background:rgba(74,222,128,.12);border:1.5px solid rgba(74,222,128,.45);border-radius:.75rem;color:#4ade80;font-family:inherit;font-size:.9rem;font-weight:700;cursor:pointer;letter-spacing:.02em;transition:background .15s,transform .1s;margin-bottom:.75rem}
.run-btn:active{background:rgba(74,222,128,.22);transform:scale(.98)}
.run-btn .arrow{font-size:1.1rem}
.hint{font-size:.68rem;color:rgba(255,255,255,.25);line-height:1.6}
</style></head><body>
<span class="badge">${escHtml(framework)}</span>
<h1>${escHtml(name)}</h1>
<p class="sub">${fileCount} source files extracted</p>
<div class="card">
  <div class="card-title">Source files</div>
  ${fileList}
  ${fileCount > 8 ? `<div class="file" style="color:rgba(255,255,255,.3)">… and ${fileCount - 8} more</div>` : ""}
</div>
<button class="run-btn" onclick="requestRun()">
  <span class="arrow">▶</span> Run Project
</button>
<p class="hint">Installs dependencies &amp; starts the dev server<br>inside OrahAI — logs stream live</p>
<script>
function requestRun(){
  window.parent.postMessage({type:'orahRunProject'},'*');
  document.querySelector('.run-btn').textContent='⏳ Starting…';
  document.querySelector('.run-btn').disabled=true;
}
</script>
</body></html>`;
}

/** Main preview route */
router.get("/projects/:id/preview", async (req, res) => {
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).send("Invalid project id");

  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
  if (!project) return res.status(404).send("Project not found");

  const files = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId));

  res.setHeader("Content-Type", "text/html");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.setHeader("Cache-Control", "no-store");

  if (files.length === 0) {
    return res.send(`<!DOCTYPE html><html><head><meta charset="utf-8">
<style>body{background:#0a0a0c;color:#4ade80;font-family:monospace;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center}
.box{border:1px solid rgba(74,222,128,.3);padding:2rem 3rem;border-radius:1rem}h2{margin:0 0 .5rem;font-size:1.1rem}p{margin:0;color:rgba(255,255,255,.4);font-size:.8rem}</style></head>
<body><div class="box"><h2>No files yet</h2><p>Add files in the Editor to see a preview.</p></div></body></html>`);
  }

  // Detect compiled frameworks
  const framework = detectFramework(files);
  if (framework) {
    return res.send(compiledProjectHtml(
      project.name,
      framework,
      files.length,
      files.map(f => f.name)
    ));
  }

  // Server-side languages — code viewer
  const lang = project.language?.toLowerCase() ?? "";
  const isServerLang = ["python","go","rust","java","c","cpp","ruby","php"].includes(lang);
  if (isServerLang && !isPreviewable(files)) {
    const mainFile = files.find(f => ["main.py","main.go","main.rs","index.php"].includes(f.name)) ?? files[0];
    const escaped = (mainFile?.content ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;");
    return res.send(`<!DOCTYPE html><html><head><meta charset="utf-8">
<style>*{box-sizing:border-box}body{margin:0;background:#0a0a0c;color:#e5e7eb;font-family:monospace}
.header{background:#111;border-bottom:1px solid #222;padding:.6rem 1rem;display:flex;align-items:center;gap:.6rem}
.badge{background:rgba(74,222,128,.15);color:#4ade80;border:1px solid rgba(74,222,128,.3);padding:.15rem .5rem;border-radius:.35rem;font-size:.65rem;text-transform:uppercase}
.fname{color:rgba(255,255,255,.4);font-size:.8rem}
pre{margin:0;padding:1rem;font-size:.78rem;line-height:1.65;white-space:pre-wrap;word-break:break-all;height:calc(100vh - 42px);overflow:auto}</style></head>
<body><div class="header"><span class="badge">${escHtml(lang)}</span><span class="fname">${escHtml(mainFile?.name ?? "")}</span></div>
<pre>${escaped}</pre></body></html>`);
  }

  // Plain HTML project — serve it with inlined CSS, CDN fallbacks
  const htmlFile = files.find(f => f.name === "index.html") ?? files.find(f => f.name.endsWith(".html"));
  const cssFiles = files.filter(f => f.name.endsWith(".css"));
  const jsFiles = files.filter(f => (f.name.endsWith(".js") || f.name.endsWith(".mjs")) && !f.name.endsWith(".min.js"));

  // Build a file map for URL rewriting
  const fileMap = new Map(files.map(f => [f.name, f.content]));

  // Inline all CSS and JS into a blob-loadable self-contained HTML
  const style = cssFiles.map(f => f.content).join("\n");
  const script = jsFiles.map(f => f.content).join("\n");

  let html: string;
  if (htmlFile) {
    html = htmlFile.content;
    // Remove existing <link> and <script src> tags for local files so we inline instead
    html = html.replace(/<link[^>]+rel=["']stylesheet["'][^>]*>/gi, "");
    html = html.replace(/<script[^>]+src=["'][^"']*["'][^>]*><\/script>/gi, "");
  } else {
    html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escHtml(project.name)}</title></head><body></body></html>`;
  }

  // Inject Tailwind CDN if used
  const usesTailwind = files.some(f => f.content.includes("tailwind") || f.content.includes("tw-"));
  const twScript = usesTailwind ? `<script src="https://cdn.tailwindcss.com"></script>` : "";

  // Inject everything
  const inlined = `<style>${style}</style>${twScript}`;
  const inlinedScript = script ? `<script type="module">${script.replace(/<\/script>/g, "<\\/script>")}</script>` : "";

  html = html.includes("</head>") ? html.replace("</head>", `${inlined}</head>`) : inlined + html;
  html = html.includes("</body>") ? html.replace("</body>", `${inlinedScript}</body>`) : html + inlinedScript;

  res.send(html);
});

/** Catch relative asset requests from previewed HTML (e.g. /api/projects/7/style.css) */
router.get("/projects/:id/:filename", async (req, res, next) => {
  // Only intercept if it looks like a static asset (not another API route)
  const { id, filename } = req.params;
  const ext = filename.split(".").pop()?.toLowerCase();
  if (!ext || !MIME[ext]) return next(); // not an asset we handle — pass through

  const projectId = parseInt(id);
  if (isNaN(projectId)) return next();
  const files = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId));
  const file = files.find(f => f.name === filename || f.path.endsWith(`/${filename}`));

  if (!file) return res.status(404).send(`/* ${filename} not found in project */`);

  res.setHeader("Content-Type", mime(filename));
  res.setHeader("Cache-Control", "no-store");
  res.send(file.content);
});

export default router;
