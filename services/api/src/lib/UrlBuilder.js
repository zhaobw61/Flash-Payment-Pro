import { env } from "../config/env.js";

const ABS_URL_RE = /^https?:\/\//i;

function normalizeBaseUrl(raw) {
  const value = String(raw || "").trim();
  if (!value || !ABS_URL_RE.test(value)) return "";
  return value.replace(/\/+$/, "");
}

export function toPublicWebUrl(pathOrUrl) {
  const raw = String(pathOrUrl || "").trim();
  if (!raw) return "";
  if (ABS_URL_RE.test(raw)) return raw;
  const base = normalizeBaseUrl(env.publicWebBaseUrl);
  if (!base) return raw;
  if (raw.startsWith("/")) return `${base}${raw}`;
  return `${base}/${raw}`;
}

export function buildFixedCheckoutUrl(paymentLinkId) {
  const id = String(paymentLinkId || "").trim();
  if (!id) return toPublicWebUrl("/fixed-pay");
  return toPublicWebUrl(`/fixed-pay/${id}`);
}

export function buildPayUrl(params) {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value === undefined || value === null || value === "") return;
    query.set(key, String(value));
  });
  return toPublicWebUrl(`/pay?${query.toString()}`);
}

