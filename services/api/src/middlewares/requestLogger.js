import crypto from "crypto";
import { info, warn } from "../utils/logger.js";

function createTraceId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  return `req_${Date.now()}_${Math.random().toString(16).slice(2)}`;
}

export function requestLogger(req, res, next) {
  const startedAt = Date.now();
  const traceId = req.headers["x-request-id"] || createTraceId();

  req.traceId = String(traceId);
  res.setHeader("x-request-id", req.traceId);

  info("http.request", "request received", {
    traceId: req.traceId,
    method: req.method,
    path: req.originalUrl,
    ip: req.ip,
  });

  res.on("finish", () => {
    const durationMs = Date.now() - startedAt;
    const log = res.statusCode >= 400 ? warn : info;
    log("http.response", "request finished", {
      traceId: req.traceId,
      method: req.method,
      path: req.originalUrl,
      statusCode: res.statusCode,
      durationMs,
    });
  });

  next();
}
