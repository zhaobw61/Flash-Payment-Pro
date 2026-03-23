function toFiniteNumber(value, fallback) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return fallback;
  return numeric;
}

/**
 * 整数参数收敛到安全区间。
 * @param {number|string} value 原始输入。
 * @param {number} fallback 默认值。
 * @param {number} [min=1] 最小值。
 * @returns {number}
 */
export function clampPositiveInteger(value, fallback, min = 1) {
  const numeric = toFiniteNumber(value, fallback);
  return Math.max(min, Math.floor(numeric));
}

/**
 * 向数组追加唯一值（带上限）。
 * @param {Array<string>} arr 目标数组。
 * @param {string} value 待追加值。
 * @param {number} limit 上限。
 * @returns {void}
 */
export function pushUnique(arr, value, limit = 20) {
  if (!value) return;
  if (!Array.isArray(arr)) return;
  if (arr.length >= Math.max(1, Number(limit || 1))) return;
  if (!arr.includes(value)) arr.push(value);
}

/**
 * 构建统一扫描统计对象。
 * @param {object} payload 参数。
 * @param {number} payload.fromBlock 起始块。
 * @param {number} payload.toBlock 结束块。
 * @param {number} payload.latestConfirmedBlock 最新确认块。
 * @param {boolean} [payload.withSerialNos=false] 是否初始化 serialNos 样本数组。
 * @returns {object}
 */
export function createScanMetrics({ fromBlock, toBlock, latestConfirmedBlock, withSerialNos = false }) {
  const base = {
    fromBlock: Number(fromBlock || 0),
    toBlock: Number(toBlock || 0),
    latestConfirmedBlock: Number(latestConfirmedBlock || 0),
    eventsFetched: 0,
    eventsParsed: 0,
    businessMatched: 0,
    paymentEvents: 0,
    ordersConfirmed: 0,
    withdrawalEvents: 0,
    idempotentSkipped: 0,
    txHashes: [],
  };
  if (withSerialNos) {
    return {
      ...base,
      serialNos: [],
    };
  }
  return base;
}
