import { Router } from "express";
import multer from "multer";
import * as tar from "tar";
import { Readable } from "stream";
import { db } from "@workspace/db";
import { projectsTable, filesTable } from "@workspace/db";

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, cb) => {
    const ok = /\.(tar\.gz|tgz)$/i.test(file.originalname) ||
      file.mimetype === "application/gzip" ||
      file.mimetype === "application/x-tar" ||
      file.mimetype === "application/x-gzip";
    cb(null, ok);
  },
});

const router = Router();

// Text file extensions we'll store content for
const TEXT_EXTS = new Set([
  "ts","tsx","js","jsx","mjs","cjs","json","md","txt","html","htm","css","scss","sass",
  "less","yaml","yml","toml","env","sh","bash","zsh","py","rb","go","rs","java","c","cpp",
  "h","hpp","php","swift","kt","dart","vue","svelte","astro","graphql","gql","sql","xml",
  "svg","gitignore","prettierrc","eslintrc","editorconfig","dockerfile","makefile",
]);

const SKIP_DIRS = new Set(["node_modules",".git",".cache","dist","build",".next","__pycache__"]);

function isTextFile(filePath: string): boolean {
  const parts = filePath.split("/");
  if (parts.some((p) => SKIP_DIRS.has(p))) return false;
  const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
  const base = parts[parts.length - 1].toLowerCase();
  return TEXT_EXTS.has(ext) || TEXT_EXTS.has(base);
}

/** Extract text files from a tar.gz Buffer */
async function extractFiles(buffer: Buffer): Promise<{ name: string; path: string; content: string }[]> {
  const results: { name: string; path: string; content: string }[] = [];

  await new Promise<void>((resolve, reject) => {
    const parser = new tar.Parser();

    parser.on("entry", (entry: any) => {
      const rawPath: string = entry.path;
      // Strip leading top-level dir (GitHub/Replit archives wrap everything in one dir)
      const stripped = rawPath.replace(/^[^/]+\//, "");
      const cleanPath = "/" + stripped;
      const name = stripped.split("/").pop() ?? stripped;

      if (entry.type !== "File" || !isTextFile(stripped)) {
        entry.resume();
        return;
      }

      const chunks: Buffer[] = [];
      entry.on("data", (chunk: Buffer) => chunks.push(chunk));
      entry.on("end", () => {
        try {
          const content = Buffer.concat(chunks).toString("utf-8");
          results.push({ name, path: cleanPath, content });
        } catch {
          // skip binary that slipped through
        }
      });
      entry.on("error", () => entry.resume());
    });

    parser.on("end", resolve);
    parser.on("error", reject);

    Readable.from(buffer).pipe(parser);
  });

  return results;
}

function parseBody(body: unknown): { url: string; branch: string; maxSizeMb: number } {
  const b = (body ?? {}) as Record<string, unknown>;
  const url = typeof b.url === "string" ? b.url.trim() : "";
  const branch = typeof b.branch === "string" ? b.branch.trim() : "main";
  const maxSizeMb = typeof b.maxSizeMb === "number" && b.maxSizeMb > 0 ? b.maxSizeMb : 500;
  return { url, branch: branch || "main", maxSizeMb };
}

function parseGitHubUrl(raw: string): { owner: string; repo: string } | null {
  try {
    const url = new URL(raw.trim().replace(/\.git$/, ""));
    if (!url.hostname.includes("github.com")) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    return { owner: parts[0], repo: parts[1] };
  } catch { return null; }
}

function parseReplitUrl(raw: string): { user: string; slug: string } | null {
  try {
    const url = new URL(raw.trim());
    if (!url.hostname.includes("replit.com")) return null;
    const atPath = url.pathname.match(/^\/@([\w-]+)\/([\w-]+)/);
    if (atPath) return { user: atPath[1], slug: atPath[2] };
    const subdomain = url.hostname.match(/^([\w-]+)\.replit\.app$/);
    if (subdomain) {
      const slug = url.pathname.split("/").filter(Boolean)[0] ?? subdomain[1];
      return { user: subdomain[1], slug };
    }
    return null;
  } catch { return null; }
}

router.post("/import/github", async (req, res) => {
  const body = parseBody(req.body);
  if (!body.url) return res.status(400).json({ error: "url is required" });
  const parsed = parseGitHubUrl(body.url);
  if (!parsed) return res.status(400).json({ error: "Invalid GitHub URL. Example: https://github.com/owner/repo" });

  const { owner, repo } = parsed;
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}`;
  let repoMeta: Record<string, any> = {};
  try {
    const ghRes = await fetch(apiUrl, {
      headers: { "Accept": "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "OrahAI-Import/1.0" },
      signal: AbortSignal.timeout(10_000),
    });
    if (!ghRes.ok) {
      const errJson = await ghRes.json().catch(() => ({})) as any;
      if (ghRes.status === 404) return res.status(404).json({ error: "Repository not found or is private." });
      return res.status(ghRes.status).json({ error: errJson.message ?? "GitHub API error" });
    }
    repoMeta = await ghRes.json() as Record<string, any>;
  } catch (err: any) {
    if (err?.name === "TimeoutError") return res.status(504).json({ error: "GitHub API timed out." });
    return res.status(502).json({ error: "Could not reach GitHub API." });
  }

  const tarballUrl = `https://api.github.com/repos/${owner}/${repo}/tarball/${body.branch}`;
  const downloadUrl = `https://github.com/${owner}/${repo}/archive/refs/heads/${repoMeta.default_branch ?? body.branch}.tar.gz`;

  const [project] = await db.insert(projectsTable).values({
    name: repoMeta.name ?? repo,
    description: repoMeta.description ?? `Imported from github.com/${owner}/${repo}`,
    language: repoMeta.language?.toLowerCase() ?? "javascript",
    isPublic: !(repoMeta.private ?? false),
  }).returning();

  res.status(201).json({
    project: { ...project, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() },
    source: { type: "github", owner, repo, branch: repoMeta.default_branch ?? body.branch, stars: repoMeta.stargazers_count ?? 0, tarballUrl, downloadUrl, maxSizeMb: body.maxSizeMb },
  });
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
  if (!req.file) return res.status(400).json({ error: "No file received. Upload a .tar.gz or .tgz file." });

  const filename = req.file.originalname;
  const fileSizeMb = req.file.size / (1024 * 1024);

  const baseName = filename
    .replace(/\.tar\.gz$/i, "")
    .replace(/\.tgz$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim() || "Uploaded Project";

  // Create the project row
  const [project] = await db.insert(projectsTable).values({
    name: baseName,
    description: `Uploaded from ${filename} (${fileSizeMb.toFixed(1)} MB)`,
    language: "javascript",
    isPublic: false,
  }).returning();

  // Extract files from the archive and insert them
  let fileCount = 0;
  try {
    const extracted = await extractFiles(req.file.buffer);

    // Detect language from file extensions
    const extCounts: Record<string, number> = {};
    for (const f of extracted) {
      const ext = f.name.split(".").pop()?.toLowerCase() ?? "";
      if (ext) extCounts[ext] = (extCounts[ext] ?? 0) + 1;
    }
    const dominant = Object.entries(extCounts).sort((a, b) => b[1] - a[1])[0]?.[0];
    const langMap: Record<string, string> = { ts: "typescript", tsx: "typescript", js: "javascript", jsx: "javascript", py: "python", rs: "rust", go: "go" };
    const language = langMap[dominant ?? ""] ?? "javascript";

    if (extracted.length > 0) {
      await db.insert(filesTable).values(
        extracted.map((f) => ({
          projectId: project.id,
          name: f.name,
          path: f.path,
          content: f.content,
        }))
      );
      fileCount = extracted.length;

      // Update language on project
      await db.update(projectsTable).set({ language }).where(
        (await import("drizzle-orm")).eq(projectsTable.id, project.id)
      );
    }
  } catch (err) {
    console.error("tar extraction error:", err);
    // Project is still created even if extraction fails
  }

  res.status(201).json({
    project: { ...project, createdAt: project.createdAt.toISOString(), updatedAt: project.updatedAt.toISOString() },
    source: { type: "upload", filename, fileSizeMb, fileCount },
  });
});

export default router;
