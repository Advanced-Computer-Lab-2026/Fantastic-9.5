import { BadRequestError } from '../utils/errors.js';

function id(value, label) {
  if (typeof value !== 'string' || !/^[a-f\d]{24}$/i.test(value)) throw new BadRequestError(`Choose a valid ${label}.`);
  return value.toLowerCase();
}

export function validateAssignmentStudent(req, res, next) {
  req.studentId = id(req.params.studentId, 'student');
  next();
}

export function validateAssignmentOptions(req, res, next) {
  if (Object.keys(req.query).some((key) => key !== 'term')) throw new BadRequestError('Filter assignment groups by term only.');
  req.termId = req.query.term === undefined ? undefined : id(req.query.term, 'academic term');
  next();
}

// #31 always shows the current term's schedule, so no query filters are accepted.
export function validateScheduleView(req, res, next) {
  if (Object.keys(req.query).length) throw new BadRequestError('The schedule view does not accept filters.');
  next();
}

export function validateGroupAssignment(req, res, next) {
  const body = req.body;
  const allowed = ['term', 'template', 'expectedScheduleVersion', 'expectedTemplateVersion'];
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !allowed.includes(key))) {
    throw new BadRequestError('Submit only the selected term, template and preview versions.');
  }
  const { expectedScheduleVersion, expectedTemplateVersion } = body;
  const validVersion = (value) => Number.isSafeInteger(value) && value >= 0;
  if (!(expectedScheduleVersion === null || validVersion(expectedScheduleVersion)) || !validVersion(expectedTemplateVersion)) {
    throw new BadRequestError('Reload the groups to obtain the current assignment and template versions.');
  }
  req.validated = { term: id(body.term, 'academic term'), template: id(body.template, 'published template'),
    expectedScheduleVersion, expectedTemplateVersion };
  next();
}
