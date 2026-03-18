const SUN_DECIMALS = 6;

export function parseDisplayAmount(amount) {
  const value = Number(amount);
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value.toFixed(SUN_DECIMALS).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

export function toSun(amount) {
  const display = parseDisplayAmount(amount);
  if (!display) return null;
  const [whole, fraction = ""] = display.split(".");
  const frac = `${fraction}${"0".repeat(SUN_DECIMALS)}`.slice(0, SUN_DECIMALS);
  return String(BigInt(whole) * 10n ** BigInt(SUN_DECIMALS) + BigInt(frac));
}

