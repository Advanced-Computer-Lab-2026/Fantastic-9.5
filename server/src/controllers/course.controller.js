import { sendSuccess } from '../utils/response.js';
import * as courseService from '../services/course.service.js';

export async function listCourses(req, res) { sendSuccess(res, await courseService.listCourses(req.query)); }
export async function getCourse(req, res) { sendSuccess(res, await courseService.getCourse(req.params.courseId)); }
export async function createCourse(req, res) { sendSuccess(res, await courseService.createCourse(req.body), 201); }
export async function updateCourse(req, res) { sendSuccess(res, await courseService.updateCourse(req.params.courseId, req.body)); }
export async function deleteCourse(req, res) { sendSuccess(res, await courseService.deleteCourse(req.params.courseId)); }
export async function importCourses(req, res) { sendSuccess(res, await courseService.importCourses(req.file.buffer), 201); }
