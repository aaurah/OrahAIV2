import { Router, type IRouter } from "express";
import healthRouter from "./health";
import authRouter from "./auth";
import projectsRouter from "./projects";
import filesRouter from "./files";
import chatRouter from "./chat";
import adminRouter from "./admin";
import importRouter from "./import";
import previewRouter from "./preview";
import runnerRouter from "./runner";
import generateRouter from "./generate";

const router: IRouter = Router();

router.use(healthRouter);
router.use(authRouter);
router.use(projectsRouter);
router.use(filesRouter);
router.use(chatRouter);
router.use(adminRouter);
router.use(importRouter);
router.use(previewRouter);
router.use(runnerRouter);
router.use(generateRouter);

export default router;
