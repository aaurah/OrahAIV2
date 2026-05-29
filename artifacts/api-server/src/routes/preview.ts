import { Router } from "express";
import { db } from "@workspace/db";
import { filesTable, projectsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

const router = Router();

const MIME: Record<string, string> = {
  js: "text/javascript", mjs: "text/javascript", jsx: "text/javascript",
  ts: "text/javascript", tsx: "text/javascript",
  css: "text/css", scss: "text/css",
  html: "text/html", htm: "text/html",
  json: "application/json",
  svg: "image/svg+xml",
  txt: "text/plain",
};

function mime(name: string) {
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  return MIME[ext] ?? "text/plain";
}

/** Serve individual project file by path */
router.get("/projects/:id/preview/file", async (req, res) => {
  const projectId = parseInt(req.params.id);
  const filePath = (req.query.path as string) ?? "/index.html";

  const [file] = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId))
    .then(files => files.filter(f => f.path === filePath || f.name === filePath.replace(/^\//, "")));

  if (!file) return res.status(404).send("File not found");
  res.setHeader("Content-Type", mime(file.name));
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.send(file.content);
});

/** Serve the assembled HTML preview for a project */
router.get("/projects/:id/preview", async (req, res) => {
  const projectId = parseInt(req.params.id);

  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
  if (!project) return res.status(404).send("Project not found");

  const files = await db.select().from(filesTable).where(eq(filesTable.projectId, projectId));

  if (files.length === 0) {
    return res.send(`<!DOCTYPE html><html><head><meta charset="utf-8">
<style>body{background:#0a0a0c;color:#4ade80;font-family:monospace;display:flex;align-items:center;justify-content:center;height:100vh;margin:0;text-align:center;}
.box{border:1px solid rgba(74,222,128,.3);padding:2rem 3rem;border-radius:1rem;}
h2{margin:0 0 .5rem;font-size:1.2rem;}p{margin:0;color:rgba(255,255,255,.5);font-size:.8rem;}</style></head>
<body><div class="box"><h2>No files yet</h2><p>Add files in the Editor tab to see a preview.</p></div></body></html>`);
  }

  // Find or build the entry HTML
  const htmlFile = files.find(f => f.name === "index.html")
    ?? files.find(f => f.name.endsWith(".html"));

  // Collect CSS and JS files
  const cssFiles = files.filter(f => f.name.endsWith(".css") || f.name.endsWith(".scss"));
  const jsFiles = files.filter(f =>
    (f.name.endsWith(".js") || f.name.endsWith(".mjs")) &&
    !f.name.includes(".min.") && !f.name.includes("node_modules")
  );

  if (htmlFile) {
    // Inline CSS and JS into the existing HTML
    let html = htmlFile.content;

    // Inject CSS
    if (cssFiles.length > 0) {
      const styleTag = `<style>${cssFiles.map(f => f.content).join("\n")}</style>`;
      html = html.includes("</head>") ? html.replace("</head>", `${styleTag}</head>`) : styleTag + html;
    }

    // Inject JS
    if (jsFiles.length > 0) {
      const scriptTag = `<script type="module">${jsFiles.map(f => f.content).join("\n")}</script>`;
      html = html.includes("</body>") ? html.replace("</body>", `${scriptTag}</body>`) : html + scriptTag;
    }

    res.setHeader("Content-Type", "text/html");
    res.setHeader("X-Frame-Options", "SAMEORIGIN");
    return res.send(html);
  }

  // No HTML — build a simple shell that runs JS/CSS
  const lang = project.language?.toLowerCase() ?? "";
  if (["python", "go", "rust", "java", "c", "cpp", "ruby"].includes(lang)) {
    // Server-side language — show code viewer
    const mainFile = files[0];
    const escaped = mainFile.content.replace(/</g, "&lt;").replace(/>/g, "&gt;");
    return res.send(`<!DOCTYPE html><html><head><meta charset="utf-8">
<style>*{box-sizing:border-box;}body{margin:0;background:#0a0a0c;color:#e5e7eb;font-family:monospace;}
.header{background:#111;border-bottom:1px solid #222;padding:.75rem 1rem;display:flex;align-items:center;gap:.75rem;}
.badge{background:rgba(74,222,128,.15);color:#4ade80;border:1px solid rgba(74,222,128,.3);padding:.2rem .6rem;border-radius:.4rem;font-size:.7rem;text-transform:uppercase;}
.file{color:rgba(255,255,255,.5);font-size:.85rem;}
pre{margin:0;padding:1rem;overflow:auto;height:calc(100vh - 50px);font-size:.8rem;line-height:1.6;white-space:pre-wrap;word-break:break-all;}
</style></head>
<body>
<div class="header"><span class="badge">${lang}</span><span class="file">${mainFile.name}</span></div>
<pre>${escaped}</pre>
</body></html>`);
  }

  // Web project without index.html — auto-generate shell
  const generated = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${project.name}</title>
<style>${cssFiles.map(f => f.content).join("\n")}</style>
</head><body>
<script type="module">${jsFiles.map(f => f.content).join("\n")}</script>
</body></html>`;

  res.setHeader("Content-Type", "text/html");
  res.setHeader("X-Frame-Options", "SAMEORIGIN");
  res.send(generated);
});

export default router;
