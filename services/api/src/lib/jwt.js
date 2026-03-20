import crypto from "crypto";

function toBase64UrlJson(value) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function parseBase64UrlJson(value) {
  return JSON.parse(Buffer.from(String(value || ""), "base64url").toString("utf8"));
}

function signHs256(input, secret) {
  return crypto.createHmac("sha256", String(secret || "")).update(input).digest("base64url");
}

function safeCompare(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

export function signJwt(payload, { expiresInSec = 7200, secret }) {
  const jwtSecret = String(secret || "");
  if (!jwtSecret) throw new Error("jwt secret is required");

  const now = Math.floor(Date.now() / 1000);
  const header = { alg: "HS256", typ: "JWT" };
  const body = { ...payload, iat: now, exp: now + Number(expiresInSec || 7200) };
  const encoded = `${toBase64UrlJson(header)}.${toBase64UrlJson(body)}`;
  const signature = signHs256(encoded, jwtSecret);
  return `${encoded}.${signature}`;
}

export function verifyJwt(token, { secret }) {
  const jwtSecret = String(secret || "");
  if (!jwtSecret) throw new Error("jwt secret is required");

  const rawToken = String(token || "");
  const parts = rawToken.split(".");
  if (parts.length !== 3) return { valid: false, reason: "token malformed" };

  const [encodedHeader, encodedBody, encodedSign] = parts;
  const expectedSign = signHs256(`${encodedHeader}.${encodedBody}`, jwtSecret);
  if (!safeCompare(encodedSign, expectedSign)) return { valid: false, reason: "signature invalid" };

  const header = parseBase64UrlJson(encodedHeader);
  if (header?.alg !== "HS256") return { valid: false, reason: "algorithm invalid" };

  const payload = parseBase64UrlJson(encodedBody);
  const now = Math.floor(Date.now() / 1000);
  if (Number(payload?.exp || 0) <= now) return { valid: false, reason: "token expired" };

  return { valid: true, payload };
}
