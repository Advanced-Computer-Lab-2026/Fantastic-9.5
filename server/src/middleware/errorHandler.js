import { AppError, NotFoundError } from '../utils/errors.js';

// Mounted last in app.js. Anything thrown in a route, middleware or service ends up
// here (Express 5 forwards errors from async handlers, so no try/catch is needed).
export function notFoundHandler(req, res, next) {
  next(new NotFoundError(`No route for ${req.method} ${req.originalUrl}`));
}

function toHttpError(err) {
  if (err instanceof AppError) {
    return { status: err.statusCode, message: err.message, details: err.details };
  }

  // Mongoose schema validation failed
  if (err.name === 'ValidationError' && err.errors) {
    const details = Object.values(err.errors).map((e) => e.message);
    return {
      status: 400,
      message: details.length === 1 ? details[0] : 'Some fields are not valid.',
      details,
    };
  }

  // A value could not be cast to its schema type, e.g. a malformed ObjectId in the URL
  if (err.name === 'CastError') {
    return { status: 400, message: `Invalid value for "${err.path}".` };
  }

  // Unique index violation
  if (err.code === 11000) {
    const field = Object.keys(err.keyPattern ?? err.keyValue ?? {})[0] ?? 'value';
    return { status: 409, message: `A record with this ${field} already exists.` };
  }

  if (err.name === 'TokenExpiredError') {
    return { status: 401, message: 'Your session has expired. Please log in again.' };
  }
  if (err.name === 'JsonWebTokenError' || err.name === 'NotBeforeError') {
    return { status: 401, message: 'Your session is not valid. Please log in again.' };
  }

  // Errors raised by Express itself, e.g. malformed JSON or an oversized body
  if (err.type === 'entity.parse.failed') {
    return { status: 400, message: 'The request body is not valid JSON.' };
  }
  if (err.type === 'entity.too.large') {
    return { status: 413, message: 'The request body is too large.' };
  }

  return { status: 500, message: 'Something went wrong on our side. Please try again.' };
}

// Express only treats a function with four parameters as an error handler.
export function errorHandler(err, req, res, next) {
  if (res.headersSent) return next(err);

  const { status, message, details } = toHttpError(err);
  if (status >= 500) console.error(err);

  res.status(status).json({ ok: false, error: { message, ...(details && { details }) } });
}
