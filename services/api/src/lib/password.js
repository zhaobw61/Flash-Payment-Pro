import crypto from "crypto";

const SCRYPT_COST = 16384;
const SCRYPT_BLOCK_SIZE = 8;
const SCRYPT_PARALLEL = 1;
const KEYLEN = 64;

function toHex(bytes) {
  return Buffer.from(bytes).toString("hex");
}

function safeEq(a, b) {
  const ab = Buffer.from(String(a));
  const bb = Buffer.from(String(b));
  if (ab.length !== bb.length) return false;
  return crypto.timingSafeEqual(ab, bb);
}

export function hashPassword(rawPassword) {
  const password = String(rawPassword || "");
  if (!password) throw new Error("password is required");

  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, KEYLEN, {
    N: SCRYPT_COST,
    r: SCRYPT_BLOCK_SIZE,
    p: SCRYPT_PARALLEL,
  });

  return `scrypt$${SCRYPT_COST}$${SCRYPT_BLOCK_SIZE}$${SCRYPT_PARALLEL}$${toHex(salt)}$${toHex(derived)}`;
}

export function verifyPassword(rawPassword, storedHash) {
  const password = String(rawPassword || "");
  const raw = String(storedHash || "");
  if (!password || !raw) return false;

  const [algo, n, r, p, saltHex, hashHex] = raw.split("$");
  if (algo !== "scrypt") return false;

  const salt = Buffer.from(saltHex || "", "hex");
  const expected = Buffer.from(hashHex || "", "hex");
  if (!salt.length || !expected.length) return false;

  const derived = crypto.scryptSync(password, salt, expected.length, {
    N: Number(n || SCRYPT_COST),
    r: Number(r || SCRYPT_BLOCK_SIZE),
    p: Number(p || SCRYPT_PARALLEL),
  });

  return safeEq(derived.toString("hex"), expected.toString("hex"));
}
