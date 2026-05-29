import express, { type Express } from "express";
import cors from "cors";
import pinoHttp from "pino-http";
import router from "./routes";
import { previewRouter } from "./routes/runner";
import { logger } from "./lib/logger";

const app: Express = express();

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
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// /api/preview/:id/* — preview proxy under /api so Replit routes it to this server
// (Replit path router sends /api/* → port 8080; bare /preview/* hits the frontend app)
app.use("/api/preview", previewRouter);
app.use("/api", router);

export default app;
