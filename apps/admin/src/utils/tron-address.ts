function getTronWeb() {
  return (window as any)?.tronWeb || (window as any)?.tronLink?.tronWeb || (window as any)?.TronWeb || null;
}

export function isEvmAddressLike(value: string) {
  return /^0x[0-9a-fA-F]{40}$/.test(String(value || '').trim());
}

function normalizeHex41(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^41[0-9a-fA-F]{40}$/.test(raw)) return raw.toLowerCase();
  if (/^0x[0-9a-fA-F]{40}$/.test(raw)) return `41${raw.slice(2)}`.toLowerCase();
  return '';
}

export function isTronAddressLike(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return false;
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(raw)) return true;
  if (/^41[0-9a-fA-F]{40}$/.test(raw)) return true;
  if (isEvmAddressLike(raw)) return true;
  return false;
}

export function isBase58TronAddress(value: string) {
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(String(value || '').trim());
}

export function isHexLikeTronAddress(value: string) {
  const raw = String(value || '').trim();
  return /^41[0-9a-fA-F]{40}$/.test(raw) || /^0x[0-9a-fA-F]{40}$/.test(raw);
}

export function toBase58Address(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  if (/^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(raw)) return raw;
  const hex41 = normalizeHex41(raw);
  if (!hex41) return raw;
  try {
    const tronWeb = getTronWeb();
    const base58 = String(tronWeb?.address?.fromHex?.(hex41) || '').trim();
    return base58 || raw;
  } catch {
    return raw;
  }
}

export function toHexAddress(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const hex41 = normalizeHex41(raw);
  if (hex41) return `0x${hex41.slice(2)}`;
  try {
    const tronWeb = getTronWeb();
    const converted = String(tronWeb?.address?.toHex?.(raw) || '').trim();
    if (/^41[0-9a-fA-F]{40}$/.test(converted)) return `0x${converted.slice(2).toLowerCase()}`;
  } catch {
    // ignore
  }
  return raw;
}

export function shortenValue(value: string, head = 8, tail = 6) {
  const raw = String(value || '').trim();
  if (!raw || raw.length <= head + tail + 3) return raw;
  return `${raw.slice(0, head)}...${raw.slice(-tail)}`;
}
