import { Router } from "express";
import multer from "multer";
import * as tar from "tar";
import * as fs from "fs";
import * as path from "path";
import * as os from "os";
import { db } from "@workspace/db";
import { projectsTable, filesTable } from "@workspace/db";
import { eq } from "drizzle-orm";

// Use workspace dir (same filesystem as pnpm store, avoids /tmp ENOSPC)
const WORK_TMP = "/home/runner/workspace/.orahrun/tmp";
fs.mkdirSync(WORK_TMP, { recursive: true });

// ─── Disk storage (handles large files without OOM) ───────────────────────────
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, WORK_TMP),
    filename: (_req, file, cb) => cb(null, `orahai-upload-${Date.now()}-${file.originalname}`),
  }),
  fileFilter: (_req, file, cb) => {
    const ok = /\.(tar\.gz|tgz)$/i.test(file.originalname) ||
      file.mimetype === "application/gzip" ||
      file.mimetype === "application/x-tar" ||
      file.mimetype === "application/x-gzip" ||
      file.mimetype === "application/octet-stream";
    cb(null, ok);
  },
});

const router = Router();

// ─── Text extensions to extract ───────────────────────────────────────────────
const TEXT_EXTS = new Set([
  "ts","tsx","js","jsx","mjs","cjs","json","md","txt","html","htm","css","scss","sass",
  "less","yaml","yml","toml","env","sh","bash","zsh","py","rb","go","rs","java","c","cpp",
  "h","hpp","php","swift","kt","dart","vue","svelte","astro","graphql","gql","sql","xml",
  "svg","gitignore","prettierrc","eslintrc","editorconfig","dockerfile","makefile",
]);

const SKIP_DIRS = new Set([
  "node_modules",".git",".cache","dist","build",".next","__pycache__",".venv","venv",
]);

const MAX_FILE_CONTENT = 500 * 1024; // 500 KB per file

function isTextFile(entryPath: string): boolean {
  const parts = entryPath.split("/");
  if (parts.some((p) => SKIP_DIRS.has(p))) return false;
  const ext = entryPath.split(".").pop()?.toLowerCase() ?? "";
  const base = parts[parts.length - 1].toLowerCase();
  return TEXT_EXTS.has(ext) || TEXT_EXTS.has(base);
}

/** Stream-extract text files from a tar.gz file on disk */
async function extractFilesFromDisk(
  filePath: string
): Promise<{ name: string; path: string; content: string }[]> {
  const results: { name: string; path: string; content: string }[] = [];

  await new Promise<void>((resolve, reject) => {
    const parser = new (tar as any).Parser();

    parser.on("entry", (entry: any) => {
      const rawPath: string = entry.path;
      // Strip the top-level wrapper directory GitHub/Replit/zip tools add
      const stripped = rawPath.replace(/^[^/]+\//, "");
      if (!stripped || stripped.endsWith("/")) { entry.resume(); return; }

      // Reject path traversal attempts (e.g. ../../etc/passwd)
      const normalized = path.posix.normalize(stripped);
      if (normalized.startsWith("..") || path.posix.isAbsolute(normalized)) {
        entry.resume();
        return;
      }

      const cleanPath = "/" + normalized;
      const name = normalized.split("/").pop() ?? normalized;

      if (entry.type !== "File" || !isTextFile(stripped)) {
        entry.resume();
        return;
      }

      const chunks: Buffer[] = [];
      let total = 0;
      entry.on("data", (chunk: Buffer) => {
        total += chunk.length;
        if (total <= MAX_FILE_CONTENT) chunks.push(chunk);
        else entry.resume(); // too large — skip the rest
      });
      entry.on("end", () => {
        if (chunks.length === 0) return;
        try {
          const content = Buffer.concat(chunks).toString("utf-8");
          results.push({ name, path: cleanPath, content });
        } catch { /* skip non-utf8 */ }
      });
      entry.on("error", () => entry.resume());
    });

    parser.on("end", resolve);
    parser.on("error", reject);

    fs.createReadStream(filePath).pipe(parser);
  });

  return results;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function parseBody(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  const url = typeof b.url === "string" ? b.url.trim() : "";
  const branch = typeof b.branch === "string" ? b.branch.trim() || "main" : "main";
  const maxSizeMb = typeof b.maxSizeMb === "number" && b.maxSizeMb > 0 ? b.maxSizeMb : 500;
  return { url, branch, maxSizeMb };
}

function parseGitHubUrl(raw: string) {
  try {
    const url = new URL(raw.trim().replace(/\.git$/, ""));
    if (url.hostname !== "github.com") return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    // Only allow safe owner/repo chars to prevent header injection
    if (!/^[\w.-]+$/.test(parts[0]) || !/^[\w.-]+$/.test(parts[1])) return null;
    return { owner: parts[0], repo: parts[1] };
  } catch { return null; }
}

function parseReplitUrl(raw: string) {
  try {
    const url = new URL(raw.trim());
    if (url.hostname !== "replit.com" && !url.hostname.endsWith(".replit.app")) return null;
    const atPath = url.pathname.match(/^\/@([\w-]+)\/([\w-]+)/);
    if (atPath) return { user: atPath[1], slug: atPath[2] };
    const sub = url.hostname.match(/^([\w-]+)\.replit\.app$/);
    if (sub) return { user: sub[1], slug: url.pathname.split("/").filter(Boolean)[0] ?? sub[1] };
    return null;
  } catch { return null; }
}

// ─── Routes ───────────────────────────────────────────────────────────────────
router.post("/import/github", async (req, res) => {
  const body = parseBody(req.body);
  if (!body.url) return res.status(400).json({ error: "url is required" });
  const parsed = parseGitHubUrl(body.url);
  if (!parsed) return res.status(400).json({ error: "Invalid GitHub URL." });

  const { owner, repo } = parsed;
  let repoMeta: Record<string, any> = {};
  try {
    const ghRes = await fetch(`https://api.github.com/repos/${owner}/${repo}`, {
      headers: { "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "OrahAI/1.0" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!ghRes.ok) {
      const e = await ghRes.json().catch(() => ({})) as any;
      return res.status(ghRes.status).json({ error: e.message ?? "GitHub API error" });
    }
    repoMeta = await ghRes.json() as any;
  } catch (err: any) {
    return res.status(err?.name === "TimeoutError" ? 504 : 502).json({ error: "Could not reach GitHub API." });
  }

  const branch = repoMeta.default_branch ?? body.branch;
  const tarballUrl = `https://api.github.com/repos/${owner}/${repo}/tarball/${branch}`;

  const [project] = await db.insert(projectsTable).values({
    name: repoMeta.name ?? repo,
    description: repoMeta.description ?? `Imported from github.com/${owner}/${repo}`,
    language: repoMeta.language?.toLowerCase() ?? "javascript",
    isPublic: !(repoMeta.private ?? false),
  }).returning();

  // Respond immediately, extract in background
  res.status(201).json({
    project: { ...project, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() },
    source: { type: "github", owner, repo, branch, tarballUrl, status: "extracting" },
  });

  // Download tarball to disk and extract
  const tmpPath = path.join(WORK_TMP, `orahai-gh-${Date.now()}-${repo}.tar.gz`);
  (async () => {
    try {
      const dlRes = await fetch(tarballUrl, {
        headers: { "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "OrahAI/1.0" },
        signal: AbortSignal.timeout(60_000),
      });
      if (!dlRes.ok || !dlRes.body) throw new Error(`Download failed: ${dlRes.status}`);

      // Stream to disk
      const writer = fs.createWriteStream(tmpPath);
      const reader = dlRes.body.getReader();
      await new Promise<void>((resolve, reject) => {
        const pump = () => reader.read().then(({ done, value }) => {
          if (done) { writer.end(); return; }
          writer.write(value, (err) => { if (err) reject(err); else pump(); });
        }).catch(reject);
        writer.on("finish", resolve);
        writer.on("error", reject);
        pump();
      });

      const extracted = await extractFilesFromDisk(tmpPath);
      if (extracted.length > 0) {
        const CHUNK = 200;
        for (let i = 0; i < extracted.length; i += CHUNK) {
          await db.insert(filesTable).values(
            extracted.slice(i, i + CHUNK).map(f => ({
              projectId: project.id, name: f.name, path: f.path, content: f.content,
            }))
          );
        }
        console.log(`[import] GitHub: extracted ${extracted.length} files for project ${project.id}`);
      }
    } catch (err) {
      console.error("[import] GitHub extraction failed:", err);
    } finally {
      fs.unlink(tmpPath, () => {});
    }
  })();
});

router.post("/import/replit", async (req, res) => {
  const body = parseBody(req.body);
  if (!body.url) return res.status(400).json({ error: "url is required" });
  const parsed = parseReplitUrl(body.url);
  if (!parsed) return res.status(400).json({ error: "Invalid Replit URL." });

  const { user, slug } = parsed;
  const tarballUrl = `https://replit.com/@${user}/${slug}.tar.gz`;

  const [project] = await db.insert(projectsTable).values({
    name: slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
    description: `Imported from replit.com/@${user}/${slug}`,
    language: "javascript",
    isPublic: true,
  }).returning();

  res.status(201).json({
    project: { ...project, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() },
    source: { type: "replit", user, slug, tarballUrl, downloadUrl: tarballUrl },
  });
});

router.post("/import/upload", upload.single("archive"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file received. Upload a .tar.gz or .tgz file." });
  }

  const tmpPath = req.file.path;
  const filename = req.file.originalname;
  const fileSizeMb = req.file.size / (1024 * 1024);

  const baseName = filename
    .replace(/\.tar\.gz$/i, "").replace(/\.tgz$/i, "")
    .replace(/[_-]+/g, " ").replace(/\b\w/g, c => c.toUpperCase()).trim()
    || "Uploaded Project";

  const [project] = await db.insert(projectsTable).values({
    name: baseName,
    description: `Uploaded from ${filename} (${fileSizeMb.toFixed(1)} MB)`,
    language: "javascript",
    isPublic: false,
  }).returning();

  // Async extraction — respond immediately so the client isn't waiting
  res.status(201).json({
    project: { ...project, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() },
    source: { type: "upload", filename, fileSizeMb, status: "extracting" },
  });

  // Extract in background after response is sent
  extractFilesFromDisk(tmpPath)
    .then(async (extracted) => {
      if (extracted.length === 0) return;

      // Detect dominant language
      const extCounts: Record<string, number> = {};
      for (const f of extracted) {
        const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
        if (ext) extCounts[ext] = (extCounts[ext] ?? 0) + 1;
      }
      const dominant = Object.entries(extCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
      const langMap: Record<string, string> = {
        ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript",
        py: "python", rs: "rust", go: "go", rb: "ruby", java: "java", php: "php",
      };
      const language = langMap[dominant ?? ""] ?? "javascript";

      // Batch insert files (in chunks of 200 to avoid huge queries)
      const CHUNK = 200;
      for (let i = 0; i < extracted.length; i += CHUNK) {
        await db.insert(filesTable).values(
          extracted.slice(i, i + CHUNK).map(f => ({
            projectId: project.id,
            name: f.name,
            path: f.path,
            content: f.content,
          }))
        );
      }

      await db.update(projectsTable).set({ language }).where(eq(projectsTable.id, project.id));
      console.log(`[import] Extracted ${extracted.length} files for project ${project.id}`);
    })
    .catch((err) => console.error("[import] Extraction failed:", err))
    .finally(() => {
      // Always clean up the tmp file
      fs.unlink(tmpPath, () => {});
    });
});

export default router;
