import { Router } from "express";
import multer from "multer";
import { db } from "@workspace/db";
import { projectsTable } from "@workspace/db";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: Infinity },
  fileFilter: (_req, file, cb) => {
    const ok = /\.(tar\.gz|tgz)$/i.test(file.originalname) ||
      file.mimetype === "application/gzip" ||
      file.mimetype === "application/x-tar" ||
      file.mimetype === "application/x-gzip";
    cb(null, ok ? true : false);
  },
});

const router = Router();

function parseBody(body: unknown): { url: string; branch: string; maxSizeMb: number } {
  const b = (body ?? {}) as Record<string, unknown>;
  const url = typeof b.url === "string" ? b.url.trim() : "";
  const branch = typeof b.branch === "string" ? b.branch.trim() : "main";
  const maxSizeMb = typeof b.maxSizeMb === "number" && b.maxSizeMb > 0 ? b.maxSizeMb : 500;
  return { url, branch: branch || "main", maxSizeMb };
}

/** Parse a GitHub URL into owner + repo */
function parseGitHubUrl(raw: string): { owner: string; repo: string } | null {
  try {
    const url = new URL(raw.trim().replace(/\.git$/, ""));
    if (!url.hostname.includes("github.com")) return null;
    const parts = url.pathname.split("/").filter(Boolean);
    if (parts.length < 2) return null;
    return { owner: parts[0], repo: parts[1] };
  } catch {
    return null;
  }
}

/** Parse a Replit URL into user + slug */
function parseReplitUrl(raw: string): { user: string; slug: string } | null {
  try {
    const url = new URL(raw.trim());
    if (!url.hostname.includes("replit.com")) return null;
    // https://replit.com/@user/slug  or  https://user.replit.app
    const atPath = url.pathname.match(/^\/@([\w-]+)\/([\w-]+)/);
    if (atPath) return { user: atPath[1], slug: atPath[2] };
    const subdomain = url.hostname.match(/^([\w-]+)\.replit\.app$/);
    if (subdomain) {
      const slug = url.pathname.split("/").filter(Boolean)[0] ?? subdomain[1];
      return { user: subdomain[1], slug };
    }
    return null;
  } catch {
    return null;
  }
}

router.post("/import/github", async (req, res) => {
  const body = parseBody(req.body);
  if (!body.url) return res.status(400).json({ error: "url is required" });
  const parsed = parseGitHubUrl(body.url);
  if (!parsed) {
    return res.status(400).json({ error: "Invalid GitHub URL. Example: https://github.com/owner/repo" });
  }

  const { owner, repo } = parsed;

  // Fetch repo metadata from GitHub public API (no auth needed for public repos)
  const apiUrl = `https://api.github.com/repos/${owner}/${repo}`;
  let repoMeta: Record<string, any> = {};
  try {
    const ghRes = await fetch(apiUrl, {
      headers: {
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "OrahAI-Import/1.0",
      },
      signal: AbortSignal.timeout(10_000),
    });
    if (!ghRes.ok) {
      const errJson = await ghRes.json().catch(() => ({})) as any;
      if (ghRes.status === 404) {
        return res.status(404).json({ error: "Repository not found or is private. Only public repos are supported." });
      }
      return res.status(ghRes.status).json({ error: errJson.message ?? "GitHub API error" });
    }
    repoMeta = await ghRes.json() as Record<string, any>;
  } catch (err: any) {
    if (err?.name === "TimeoutError") {
      return res.status(504).json({ error: "GitHub API timed out. Please try again." });
    }
    return res.status(502).json({ error: "Could not reach GitHub API. Check your connection." });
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
    project: {
      ...project,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    },
    source: {
      type: "github",
      owner,
      repo,
      branch: repoMeta.default_branch ?? body.branch,
      stars: repoMeta.stargazers_count ?? 0,
      size: repoMeta.size ?? 0,
      tarballUrl,
      downloadUrl,
      maxSizeMb: body.maxSizeMb,
    },
  });
});

router.post("/import/replit", async (req, res) => {
  const body = parseBody(req.body);
  if (!body.url) return res.status(400).json({ error: "url is required" });
  const parsed = parseReplitUrl(body.url);
  if (!parsed) {
    return res.status(400).json({ error: "Invalid Replit URL. Example: https://replit.com/@username/repl-name" });
  }

  const { user, slug } = parsed;
  const tarballUrl = `https://replit.com/@${user}/${slug}.tar.gz`;

  // Replit doesn't have a public metadata API — create project from URL info
  const [project] = await db.insert(projectsTable).values({
    name: slug.replace(/-/g, " ").replace(/\b\w/g, c => c.toUpperCase()),
    description: `Imported from replit.com/@${user}/${slug}`,
    language: "javascript",
    isPublic: true,
  }).returning();

  res.status(201).json({
    project: {
      ...project,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    },
    source: {
      type: "replit",
      user,
      slug,
      tarballUrl,
      downloadUrl: tarballUrl,
      maxSizeMb: body.maxSizeMb,
    },
  });
});

router.post("/import/upload", upload.single("archive"), async (req, res) => {
  if (!req.file) {
    return res.status(400).json({ error: "No file received. Upload a .tar.gz or .tgz file." });
  }

  const filename = req.file.originalname;
  const fileSizeMb = req.file.size / (1024 * 1024);

  // Derive a project name from the filename (strip extensions)
  const baseName = filename
    .replace(/\.tar\.gz$/i, "")
    .replace(/\.tgz$/i, "")
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim() || "Uploaded Project";

  const [project] = await db.insert(projectsTable).values({
    name: baseName,
    description: `Uploaded from ${filename} (${fileSizeMb.toFixed(1)} MB)`,
    language: "javascript",
    isPublic: false,
  }).returning();

  res.status(201).json({
    project: {
      ...project,
      createdAt: project.createdAt.toISOString(),
      updatedAt: project.updatedAt.toISOString(),
    },
    source: {
      type: "upload",
      filename,
      fileSizeMb,
    },
  });
});

export default router;
