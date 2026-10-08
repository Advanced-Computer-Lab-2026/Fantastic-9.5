import { Router } from "express";
import { create, detail, list, report } from "../controllers/courseOfferingController.js";

const router = Router();

router.get("/report", report);
router.get("/", list);
router.get("/:id", detail);
router.post("/", create);

export default router;
