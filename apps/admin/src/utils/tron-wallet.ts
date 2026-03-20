import { reactive } from 'vue';

import { adminApi } from '#/api';

const STORAGE_KEY = 'flash_admin_tron_wallet';

type TronWalletState = {
  contractAddress: string;
  walletAddress: string;
  ownerAddress: string;
  isOwner: boolean;
  connected: boolean;
  ready: boolean;
};

export const tronWalletState = reactive<TronWalletState>({
  contractAddress: '',
  walletAddress: '',
  ownerAddress: '',
  isOwner: false,
  connected: false,
  ready: false,
});

let listenersBound = false;

function saveWalletAddress(address: string) {
  if (address) {
    localStorage.setItem(STORAGE_KEY, address);
  } else {
    localStorage.removeItem(STORAGE_KEY);
  }
}

function loadSavedWalletAddress() {
  return String(localStorage.getItem(STORAGE_KEY) || '').trim();
}

export function toText(value: any) {
  if (value === null || value === undefined) return '';
  const raw =
    typeof value === 'bigint'
      ? value.toString()
      : typeof value === 'object' && typeof value.toString === 'function'
        ? value.toString()
        : String(value);
  return toDisplayAddress(raw);
}

export function toDisplayAddress(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const hex = /^41[0-9a-fA-F]{40}$/.test(raw)
    ? raw
    : /^0x[0-9a-fA-F]{40}$/.test(raw)
      ? `41${raw.slice(2)}`
      : '';
  if (!hex) return raw;

  const tronWeb = getTronWeb();
  try {
    const base58 = String(tronWeb?.address?.fromHex?.(hex) || '').trim();
    if (base58) return base58;
  } catch {
    // ignore conversion errors
  }

  try {
    const injectedTronWeb = (window as any)?.TronWeb;
    const base58 = String(injectedTronWeb?.address?.fromHex?.(hex) || '').trim();
    if (base58) return base58;
  } catch {
    // ignore conversion errors
  }

  return raw;
}

export function getTronWeb() {
  return (window as any)?.tronWeb || (window as any)?.tronLink?.tronWeb;
}

export function normalizeAddress(address: string) {
  const raw = String(address || '').trim();
  if (!raw) return '';
  if (/^41[0-9a-fA-F]{40}$/.test(raw)) return raw.toLowerCase();
  if (/^0x[0-9a-fA-F]{40}$/.test(raw)) return `41${raw.slice(2)}`.toLowerCase();

  const tronWeb = getTronWeb();
  try {
    const hex = String(tronWeb?.address?.toHex?.(raw) || '').trim();
    if (/^41[0-9a-fA-F]{40}$/.test(hex)) return hex.toLowerCase();
  } catch {
    // ignore
  }

  try {
    const injectedTronWeb = (window as any)?.TronWeb;
    const hex = String(injectedTronWeb?.address?.toHex?.(raw) || '').trim();
    if (/^41[0-9a-fA-F]{40}$/.test(hex)) return hex.toLowerCase();
  } catch {
    // ignore
  }

  return raw.toLowerCase();
}

export function sameAddress(left: string, right: string) {
  const l = normalizeAddress(left);
  const r = normalizeAddress(right);
  return Boolean(l) && l === r;
}

export function ensureAddress(address: string, fieldName: string) {
  const tronWeb = getTronWeb();
  const raw = String(address || '').trim();
  if (!raw) throw new Error(`${fieldName} 不能为空`);
  if (!tronWeb) throw new Error('TronLink 未注入，无法校验地址');
  try {
    tronWeb.address.toHex(raw);
  } catch {
    throw new Error(`${fieldName} 不是有效的 Tron 地址`);
  }
  return raw;
}

export async function loadSharedContractAddress(force = false) {
  if (!force && tronWalletState.contractAddress) {
    return tronWalletState.contractAddress;
  }
  const config = await adminApi.getTronConfig();
  const source = (config as any)?.data ? (config as any).data : config;
  const address = String(source?.sharedContractAddress || source?.contracts?.shared || '').trim();
  if (address) {
    tronWalletState.contractAddress = address;
  }
  return tronWalletState.contractAddress;
}

function bindWalletListeners() {
  if (listenersBound) return;
  listenersBound = true;
  const tronLink = (window as any)?.tronLink;
  if (!tronLink?.on) return;

  tronLink.on('accountsChanged', (accounts: string[]) => {
    const wallet = String((accounts || [])[0] || '').trim();
    if (wallet) {
      tronWalletState.walletAddress = wallet;
      tronWalletState.connected = true;
      saveWalletAddress(wallet);
    } else {
      tronWalletState.walletAddress = '';
      tronWalletState.connected = false;
      tronWalletState.isOwner = false;
      saveWalletAddress('');
    }
  });
}

export async function connectTronWallet() {
  const tronLink = (window as any)?.tronLink;
  if (!tronLink?.request) {
    throw new Error('未检测到 TronLink，请在 TronLink 环境中打开');
  }
  await tronLink.request({ method: 'tron_requestAccounts' });
  const tronWeb = getTronWeb();
  const walletAddress = String(tronWeb?.defaultAddress?.base58 || '').trim();
  if (!walletAddress) throw new Error('未获取到钱包地址');
  tronWalletState.walletAddress = walletAddress;
  tronWalletState.connected = true;
  tronWalletState.ready = true;
  saveWalletAddress(walletAddress);
  bindWalletListeners();
  return walletAddress;
}

export async function hydrateTronWalletState() {
  if (tronWalletState.ready) return;
  tronWalletState.ready = true;
  const savedWallet = loadSavedWalletAddress();
  if (savedWallet) {
    tronWalletState.walletAddress = savedWallet;
    tronWalletState.connected = true;
  }
  try {
    await loadSharedContractAddress(false);
  } catch {
    // ignore config request errors in hydrate
  }
  bindWalletListeners();
}

export async function getSharedContract(abi: any, contractAddress?: string) {
  const tronWeb = getTronWeb();
  if (!tronWeb) throw new Error('TronLink 未注入，请在 TronLink 环境中使用');
  const address = String(contractAddress || tronWalletState.contractAddress || '').trim();
  const target = address || (await loadSharedContractAddress(false));
  if (!target) {
    throw new Error('未获取到共享合约地址，请检查 /api/tron/config 返回值');
  }
  return tronWeb.contract(abi, target);
}

export async function refreshOwnerStatus(abi: any, contractAddress?: string) {
  const contract = await getSharedContract(abi, contractAddress);
  const owner = await contract.owner().call();
  tronWalletState.ownerAddress = toText(owner);
  tronWalletState.isOwner =
    !!tronWalletState.walletAddress && sameAddress(tronWalletState.walletAddress, tronWalletState.ownerAddress);
  return tronWalletState.isOwner;
}
