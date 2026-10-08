// Throw these from services. The central error handler (middleware/errorHandler.js)
// turns them into `{ ok: false, error: { message, details? } }` with the right status.
// Write messages the end user can act on: they are shown in the UI.
export class AppError extends Error {
  constructor(message, statusCode = 500, details) {
    super(message);
    this.name = this.constructor.name;
    this.statusCode = statusCode;
    this.details = details; // optional array of field-level messages
  }
}

export class BadRequestError extends AppError {
  constructor(message = 'The request is not valid.', details) {
    super(message, 400, details);
  }
}

export class UnauthorizedError extends AppError {
  constructor(message = 'Please log in to continue.') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message = 'You do not have permission to do this.') {
    super(message, 403);
  }
}

export class NotFoundError extends AppError {
  constructor(message = 'We could not find what you asked for.') {
    super(message, 404);
  }
}

// Business-rule clashes: duplicate records, full slots, deadline passed, timetable conflict
export class ConflictError extends AppError {
  constructor(message = 'This conflicts with existing data.', details) {
    super(message, 409, details);
  }
}
