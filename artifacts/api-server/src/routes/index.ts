import { Router, type IRouter } from "express";
import healthRouter from "./health";
import projectsRouter from "./projects";
import filesRouter from "./files";
import chatRouter from "./chat";
import adminRouter from "./admin";
import importRouter from "./import";

const router: IRouter = Router();

router.use(healthRouter);
router.use(projectsRouter);
router.use(filesRouter);
router.use(chatRouter);
router.use(adminRouter);
router.use(importRouter);

export default router;
