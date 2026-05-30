import express, { type Express } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import compression from "compression";
import pinoHttp from "pino-http";
import router from "./routes";
import { previewRouter } from "./routes/runner";
import { authMiddleware } from "./middlewares/authMiddleware";
import { logger } from "./lib/logger";

const app: Express = express();

// Compress responses ≥1 KB — reduces payload size by ~70%
app.use(compression({ level: 6, threshold: 1024 }));

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: req.url?.split("?")[0],
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
// In production set CORS_ORIGINS to your frontend URL (comma-separated).
// Omitting it (or setting to *) reflects the request origin — fine for dev, not for prod.
const corsOrigins = process.env.CORS_ORIGINS
  ? process.env.CORS_ORIGINS.split(",").map((o) => o.trim())
  : true;
app.use(cors({ credentials: true, origin: corsOrigins }));
app.use(cookieParser());
app.use(express.json({ limit: "10mb" }));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));
app.use(authMiddleware);

// /api/preview/:id/* — preview proxy under /api so Replit routes it to this server
app.use("/api/preview", previewRouter);
app.use("/api", router);

// Global error handler — catches unhandled errors without leaking stack traces
app.use((err: unknown, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  logger.error({ err }, "Unhandled error");
  if (!res.headersSent) {
    res.status(500).json({ error: "Internal server error" });
  }
});

export default app;
