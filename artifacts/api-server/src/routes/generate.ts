import { Router } from "express";
import { db } from "@workspace/db";
import { projectsTable, filesTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import OpenAI from "openai";

const router = Router();

type GenStatus = "generating" | "done" | "error";
const genState = new Map<number, { status: GenStatus; fileCount: number; error?: string }>();

function getOpenAI() {
  const baseURL = process.env.AI_INTEGRATIONS_OPENAI_BASE_URL;
  const apiKey = process.env.AI_INTEGRATIONS_OPENAI_API_KEY ?? "placeholder";
  if (!baseURL) throw new Error("AI_INTEGRATIONS_OPENAI_BASE_URL not set");
  return new OpenAI({ baseURL, apiKey });
}

const SYSTEM_PROMPT = `You are a world-class frontend engineer and UI/UX designer.
Generate a COMPLETE, PRODUCTION-QUALITY web app from a project name and description.
Return ONLY a valid JSON object — no markdown, no prose, no code fences.

JSON format:
{
  "files": [
    { "name": "index.html", "path": "/index.html", "content": "..." },
    { "name": "style.css",  "path": "/style.css",  "content": "..." },
    { "name": "app.js",     "path": "/app.js",      "content": "..." }
  ]
}

═══════════════════════════════════════════════════
DESIGN REQUIREMENTS (non-negotiable)
═══════════════════════════════════════════════════
1. VISUAL POLISH — every app must look like a $500 Dribbble shot:
   • Deep gradient background: use radial-gradient or linear-gradient with rich dark colors
     (e.g. #0f0c29 → #302b63 → #24243e  or  #0a0a0f → #1a1a2e → #16213e)
   • Glassmorphism cards: background: rgba(255,255,255,0.07); backdrop-filter: blur(20px);
     border: 1px solid rgba(255,255,255,0.12); border-radius: 20px;
   • Smooth CSS animations: fade-in on load, hover scale transforms, transitions on all interactive elements
   • Typography: use Google Fonts (Inter or Plus Jakarta Sans) loaded via <link>
   • Color accent: pick ONE strong accent color and use it consistently (e.g. #6366f1 purple, #22c55e green, #f59e0b amber)
   • Icons: use emoji or Unicode symbols for icons — no external icon libraries needed
   • Subtle shadows: box-shadow: 0 20px 60px rgba(0,0,0,0.4);

2. LAYOUT — mobile-first, fully responsive:
   • CSS Grid and Flexbox throughout
   • max-width: 480px centered on desktop, full-width on mobile
   • Proper padding: 16-24px on mobile, more on desktop
   • No horizontal scroll

3. FULLY FUNCTIONAL — not a skeleton:
   • All API calls must work immediately on load (no "search first" gates unless necessary)
   • Show loading skeletons while data loads (animated shimmer)
   • Show error states gracefully
   • All interactive elements must actually do something

═══════════════════════════════════════════════════
WEATHER APP RULES (use when building weather apps)
═══════════════════════════════════════════════════
For any weather app:
• Geocoding: GET https://geocoding-api.open-meteo.com/v1/search?name={city}&count=5&language=en&format=json
  Response: { results: [{ id, name, latitude, longitude, country, admin1 }] }
• Forecast: GET https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}
  &hourly=temperature_2m,weathercode,precipitation_probability
  &daily=weathercode,temperature_2m_max,temperature_2m_min,precipitation_probability_max,sunrise,sunset
  &current_weather=true
  &temperature_unit=fahrenheit
  &wind_speed_unit=mph
  &timezone=auto
  &forecast_days=7
• WMO weather codes → human labels:
  0:"Clear sky", 1:"Mainly clear", 2:"Partly cloudy", 3:"Overcast",
  45:"Foggy", 48:"Icy fog", 51:"Light drizzle", 53:"Drizzle", 55:"Heavy drizzle",
  61:"Light rain", 63:"Rain", 65:"Heavy rain", 71:"Light snow", 73:"Snow", 75:"Heavy snow",
  80:"Rain showers", 81:"Heavy showers", 82:"Violent showers", 95:"Thunderstorm", 99:"Heavy thunderstorm"
• WMO code → emoji icon:
  0:"☀️", 1:"🌤️", 2:"⛅", 3:"☁️", 45:"🌫️", 48:"🌫️", 51:"🌦️", 53:"🌦️", 55:"🌧️",
  61:"🌧️", 63:"🌧️", 65:"🌧️", 71:"🌨️", 73:"❄️", 75:"❄️", 80:"🌦️", 81:"🌧️",
  82:"⛈️", 95:"⛈️", 99:"⛈️"
• Required sections (in order):
  1. Search bar (autocomplete dropdown from geocoding API, default to New York)
  2. Current conditions hero: big temperature, weather icon + label, feels-like
  3. Stats row: 💨 Wind, 💧 Humidity, ☀️ UV Index (use current_weather for wind, add current hourly for rest)
  4. Hourly trend chart (next 24 hours): pure CSS/SVG or canvas-based — draw a smooth area chart with temp labels
  5. 7-day forecast grid (2 columns): each card shows day name, icon, high/low, precipitation %
  6. Sunrise/sunset card
• Default city: New York (lat: 40.7128, lon: -74.0060) — load immediately without waiting for user input
• Hourly chart: use inline SVG polyline — compute SVG path from hourly temperatures, fill with gradient

═══════════════════════════════════════════════════
CSS PATTERNS TO USE
═══════════════════════════════════════════════════
:root {
  --bg: #0f0c29;
  --surface: rgba(255,255,255,0.07);
  --border: rgba(255,255,255,0.12);
  --text: #f1f5f9;
  --muted: rgba(255,255,255,0.5);
  --accent: #818cf8;  /* or your chosen accent */
  --radius: 20px;
}
body {
  background: linear-gradient(135deg, #0f0c29, #302b63, #24243e);
  min-height: 100vh;
  font-family: 'Inter', sans-serif;
  color: var(--text);
  margin: 0;
}
.card {
  background: var(--surface);
  backdrop-filter: blur(20px);
  -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--border);
  border-radius: var(--radius);
  padding: 20px;
}

═══════════════════════════════════════════════════
LOADING SKELETON PATTERN
═══════════════════════════════════════════════════
.skeleton { background: linear-gradient(90deg, rgba(255,255,255,0.05) 25%, rgba(255,255,255,0.1) 50%, rgba(255,255,255,0.05) 75%); background-size: 200% 100%; animation: shimmer 1.5s infinite; border-radius: 8px; }
@keyframes shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }

═══════════════════════════════════════════════════
GENERAL RULES
═══════════════════════════════════════════════════
- All CSS in style.css, all JS in app.js, HTML structure in index.html
- index.html must link to style.css AND app.js (defer)
- Load Inter font: <link href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&display=swap" rel="stylesheet">
- No external JS libraries (Chart.js, lodash, etc.) — use vanilla JS only
- Charts must be pure SVG or Canvas drawn with JS
- Up to 6 files maximum
- Each file can be up to 800 lines — do NOT truncate, DO NOT add "// ... rest of implementation" placeholders
- The app MUST work the first time it loads — no broken states`;

async function generateFiles(projectId: number, name: string, description: string) {
  const openai = getOpenAI();

  const userPrompt = `Project name: "${name}"
Description: "${description || name}"

Build the complete, production-quality app now. Remember:
- Beautiful glassmorphism dark UI, not plain/minimal
- Fully functional with real API calls on load
- No placeholders or "TODO" comments — complete implementation only
- Return ONLY the JSON object, nothing else`;

  const completion = await openai.chat.completions.create({
    model: "gpt-4o",
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: userPrompt },
    ],
    max_tokens: 16000,
    response_format: { type: "json_object" },
  });

  const raw = completion.choices[0]?.message?.content ?? "{}";
  let parsed: { files?: { name: string; path: string; content: string }[] };
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error("AI returned invalid JSON");
  }

  const files = parsed.files ?? [];
  if (files.length === 0) throw new Error("AI generated no files");

  // Delete any existing files first (re-generate)
  await db.delete(filesTable).where(eq(filesTable.projectId, projectId));

  // Insert generated files
  await db.insert(filesTable).values(
    files.map(f => ({
      projectId,
      name: f.name,
      path: f.path.startsWith("/") ? f.path : `/${f.name}`,
      content: f.content ?? "",
    }))
  );

  // Update project language based on files
  const hasTS = files.some(f => f.name.endsWith(".ts") || f.name.endsWith(".tsx"));
  const hasPy = files.some(f => f.name.endsWith(".py"));
  const language = hasTS ? "typescript" : hasPy ? "python" : "javascript";
  await db.update(projectsTable).set({ language, updatedAt: new Date() }).where(eq(projectsTable.id, projectId));

  return files.length;
}

// Start generation (fire and forget, returns 202 immediately)
router.post("/projects/:id/generate", async (req, res) => {
  if (!req.isAuthenticated()) return res.status(401).json({ error: "Not authenticated" });
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  const [project] = await db.select().from(projectsTable).where(eq(projectsTable.id, projectId));
  if (!project) return res.status(404).json({ error: "Project not found" });

  // Already generating
  const existing = genState.get(projectId);
  if (existing?.status === "generating") {
    return res.status(202).json({ status: "generating" });
  }

  genState.set(projectId, { status: "generating", fileCount: 0 });
  res.status(202).json({ status: "generating" });

  // Generate in background
  generateFiles(projectId, project.name, project.description ?? project.name)
    .then(fileCount => {
      genState.set(projectId, { status: "done", fileCount });
      console.log(`[generate] Project ${projectId}: generated ${fileCount} files`);
    })
    .catch(err => {
      genState.set(projectId, { status: "error", fileCount: 0, error: String(err?.message ?? err) });
      console.error(`[generate] Project ${projectId} failed:`, err);
    })
    .finally(() => {
      // Auto-evict from in-memory map after 1 hour so map doesn't grow unbounded
      setTimeout(() => genState.delete(projectId), 60 * 60 * 1000);
    });
});

// Poll generation status
router.get("/projects/:id/generate/status", async (req, res) => {
  const projectId = parseInt(req.params.id);
  if (isNaN(projectId)) return res.status(400).json({ error: "Invalid project id" });
  const state = genState.get(projectId);
  if (!state) {
    // Check if project has files (generation may have been done in a previous server run)
    const files = await db.select({ id: filesTable.id }).from(filesTable).where(eq(filesTable.projectId, projectId));
    return res.json({ status: files.length > 0 ? "done" : "idle", fileCount: files.length });
  }
  res.json(state);
});

export default router;
