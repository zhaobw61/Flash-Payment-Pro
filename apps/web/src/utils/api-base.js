export function normalizeApiBase(input, fallback = "http://localhost:3000") {
  const raw = String(input ?? "").trim();
  if (!raw) return String(fallback).replace(/\/+$/, "");
  if (raw === "/" || raw === "./") return "";
  return raw.replace(/\/+$/, "");
}

