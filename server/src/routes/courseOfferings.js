import { Router } from "express";
import { create, detail, list, published, publication, remove, removeSlot, report, update, updateSlot } from "../controllers/CourseOfferingController.js";

const router = Router();

router.get("/report", report);
router.get("/published", published);
router.get("/", list);
router.get("/:id", detail);
router.post("/", create);
router.patch("/:id/slots/:slotIndex", updateSlot);
router.patch("/:id/publication", publication);
router.patch("/:id", update);
router.delete("/:id/slots/:slotIndex", removeSlot);
router.delete("/:id", remove);

export default router;
