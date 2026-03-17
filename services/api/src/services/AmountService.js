const SUN_DECIMALS = 6;

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function parseDisplayAmount(amount) {
  // 步骤1：尝试将输入金额转为 Number。
  const value = Number(amount);

  // 步骤2：校验金额必须是有限正数，不合法直接返回 null。
  if (!Number.isFinite(value) || value <= 0) {
    return null;
  }

  // 步骤3：统一保留最多 6 位小数，再去掉尾部无效 0。
  return value.toFixed(SUN_DECIMALS).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function toSun(amount) {
  // 步骤1：先复用 parseDisplayAmount 做输入规范化。
  const display = parseDisplayAmount(amount);
  if (!display) return null;

  // 步骤2：拆分整数和小数部分。
  const [whole, fraction = ""] = display.split(".");

  // 步骤3：小数部分右补 0 到 6 位，确保可以按 sun 计算。
  const frac = `${fraction}${"0".repeat(SUN_DECIMALS)}`.slice(0, SUN_DECIMALS);

  // 步骤4：用 BigInt 做精确换算，避免浮点误差。
  return String(BigInt(whole) * 10n ** BigInt(SUN_DECIMALS) + BigInt(frac));
}
