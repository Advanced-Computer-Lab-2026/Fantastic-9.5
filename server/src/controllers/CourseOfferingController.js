import {
  buildOfferingReport,
  createCourseOffering,
  getCourseOffering,
  listCourseOfferings,
} from "../services/courseOfferingService.js";

function sendError(res, error) {
  const status = error.message === "Course offering not found" ? 404 : 400;
  return res.status(status).json({ ok: false, error: { message: error.message } });
}

export function list(req, res) {
  return res.json({ ok: true, data: listCourseOfferings(req.query) });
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

export function report(req, res) {
  return res.json({ ok: true, data: buildOfferingReport(req.query) });
}
