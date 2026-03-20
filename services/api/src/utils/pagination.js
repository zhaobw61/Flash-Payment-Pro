function toSafeInt(value, fallback) {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.trunc(num);
}

export function parsePagination(query = {}, defaults = {}) {
  const defaultPage = Math.max(1, toSafeInt(defaults.page, 1));
  const defaultPageSize = Math.max(1, toSafeInt(defaults.pageSize, 20));
  const maxPageSize = Math.max(defaultPageSize, toSafeInt(defaults.maxPageSize, 100));

  const page = Math.max(1, toSafeInt(query.page, defaultPage));
  const pageSize = Math.min(maxPageSize, Math.max(1, toSafeInt(query.pageSize, defaultPageSize)));
  const skip = (page - 1) * pageSize;
  return { page, pageSize, skip };
}

export function normalizeDateRange(query = {}) {
  const dateFrom = String(query.dateFrom || "").trim();
  const dateTo = String(query.dateTo || "").trim();
  const range = {};
  if (dateFrom) range.$gte = dateFrom;
  if (dateTo) range.$lte = dateTo;
  return Object.keys(range).length > 0 ? range : null;
}

export function packPage(items, total, page, pageSize) {
  return {
    items,
    total,
    page,
    pageSize,
    hasMore: page * pageSize < total,
  };
}
