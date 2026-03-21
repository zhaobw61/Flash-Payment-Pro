const DEFAULT_DECIMALS = 6;

function normalizeDecimals(decimals) {
  const value = Number(decimals);
  if (!Number.isFinite(value) || value < 0) return DEFAULT_DECIMALS;
  return Math.floor(value);
}

export function parseDisplayAmount(amount, decimals = DEFAULT_DECIMALS) {
  const raw = String(amount ?? "").trim();
  if (!raw) return null;
  if (!/^\d+(\.\d+)?$/.test(raw)) return null;

  const normalizedDecimals = normalizeDecimals(decimals);
  const [wholeRaw, fractionRaw = ""] = raw.split(".");
  const whole = wholeRaw.replace(/^0+(?=\d)/, "") || "0";
  if (fractionRaw.length > normalizedDecimals) return null;

  const paddedFraction = fractionRaw.padEnd(normalizedDecimals, "0");
  const minimal = `${whole}${paddedFraction}`.replace(/^0+(?=\d)/, "") || "0";
  if (BigInt(minimal) <= 0n) return null;

  const fraction = paddedFraction.replace(/0+$/, "");
  return fraction ? `${whole}.${fraction}` : whole;
}

export function toSun(amount, decimals = DEFAULT_DECIMALS) {
  const display = parseDisplayAmount(amount, decimals);
  if (!display) return null;

  const normalizedDecimals = normalizeDecimals(decimals);
  const [whole = "0", fraction = ""] = display.split(".");
  const frac = fraction.padEnd(normalizedDecimals, "0");
  return `${whole}${frac}`.replace(/^0+(?=\d)/, "") || "0";
}
