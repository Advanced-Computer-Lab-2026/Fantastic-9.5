import {
  buildOfferingReport,
  createCourseOffering,
  deleteCourseOffering,
  deleteCourseOfferingSlot,
  getCourseOffering,
  listCourseOfferings,
  listPublishedCourseOfferings,
  updateCourseOfferingPublication,
  updateCourseOffering,
  updateCourseOfferingSlot,
} from "../services/CourseOfferingService.js";

function sendError(res, error) {
  const status = error.message === "Course offering not found" || error.message === "Slot not found" ? 404 : error.message.startsWith("Timetable conflict") || error.message.includes("capacity") || error.message.includes("already exists") || error.message.includes("still assigned") || error.message.includes("active student") ? 409 : 400;
  return res.status(status).json({ ok: false, error: { message: error.message } });
}

export function list(req, res) {
  return res.json({ ok: true, data: listCourseOfferings(req.query) });
}

export function published(req, res) {
  return res.json({ ok: true, data: listPublishedCourseOfferings(req.query) });
}

export function detail(req, res) {
  try {
    return res.json({ ok: true, data: getCourseOffering(req.params.id) });
  } catch (error) {
    return sendError(res, error);
  }
}

export function create(req, res) {
  try {
    return res.status(201).json({ ok: true, data: createCourseOffering(req.body) });
  } catch (error) {
    return sendError(res, error);
  }
}

export function update(req, res) {
  try {
    return res.json({ ok: true, data: updateCourseOffering(req.params.id, req.body) });
  } catch (error) {
    return sendError(res, error);
  }
}

export function publication(req, res) {
  try {
    const requestedStatus = req.body?.publicationStatus ?? (req.body?.isPublished === true ? "published" : req.body?.isPublished === false ? "unpublished" : undefined);
    return res.json({ ok: true, data: updateCourseOfferingPublication(req.params.id, requestedStatus) });
  } catch (error) {
    return sendError(res, error);
  }
}

export function updateSlot(req, res) {
  try {
    return res.json({ ok: true, data: updateCourseOfferingSlot(req.params.id, req.params.slotIndex, req.body) });
  } catch (error) {
    return sendError(res, error);
  }
}

export function remove(req, res) {
  try {
    return res.json({ ok: true, data: deleteCourseOffering(req.params.id) });
  } catch (error) {
    return sendError(res, error);
  }
}

export function removeSlot(req, res) {
  try {
    return res.json({ ok: true, data: deleteCourseOfferingSlot(req.params.id, req.params.slotIndex) });
  } catch (error) {
    return sendError(res, error);
  }
}

export function report(req, res) {
  return res.json({ ok: true, data: buildOfferingReport(req.query) });
}
