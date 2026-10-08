// Success responses are always `{ ok: true, data }`. Failures go through the central
// error handler instead, so controllers never build error responses themselves.
export function sendSuccess(res, data, status = 200) {
  res.status(status).json({ ok: true, data });
}
