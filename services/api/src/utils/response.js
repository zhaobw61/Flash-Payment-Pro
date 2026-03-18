export function ok(res, data = {}, message = "ok") {
  return res.json({ code: 0, message, data });
}

export function fail(res, code, message, data = {}, statusCode = 400) {
  return res.status(statusCode).json({ code, message, data });
}

