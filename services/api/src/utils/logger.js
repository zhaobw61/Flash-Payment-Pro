import { env } from "../config/env.js";

const LEVEL_WEIGHT = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

const configuredLevel = String(env.logLevel || "info").toLowerCase();
const minWeight = LEVEL_WEIGHT[configuredLevel] || LEVEL_WEIGHT.info;

function canLog(level) {
  const weight = LEVEL_WEIGHT[level] || LEVEL_WEIGHT.info;
  return weight >= minWeight;
}

function normalizeError(error) {
  if (!error) return undefined;
  return {
    message: error.message,
    stack: error.stack,
  };
}

function formatMeta(meta) {
  if (!meta || typeof meta !== "object") return "";
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch {
    return " [meta_unserializable]";
  }
}

function write(level, scope, message, meta) {
  if (!canLog(level)) return;
  const time = new Date().toISOString();
  const upperLevel = level.toUpperCase();
  const detail = formatMeta(meta);
  // eslint-disable-next-line no-console
  console.log(`[${time}] [${upperLevel}] [${scope}] ${message}${detail}`);
}

export function debug(scope, message, meta = {}) {
  write("debug", scope, message, meta);
}

export function info(scope, message, meta = {}) {
  write("info", scope, message, meta);
}

export function warn(scope, message, meta = {}) {
  write("warn", scope, message, meta);
}

export function error(scope, message, meta = {}) {
  write("error", scope, message, meta);
}

export function errorMeta(errorValue, extra = {}) {
  return {
    ...extra,
    error: normalizeError(errorValue),
  };
}
