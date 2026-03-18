import { error, errorMeta } from "../utils/logger.js";

export function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  const statusCode = err.statusCode || 500;
  const code = err.code || 5000;
  const message = err.message || "internal server error";

  error(
    "http.error",
    "request failed",
    errorMeta(err, {
      traceId: req?.traceId || "",
      method: req?.method,
      path: req?.originalUrl,
      statusCode,
      code,
    }),
  );

  return res.status(statusCode).json({ code, message, data: {} });
}

