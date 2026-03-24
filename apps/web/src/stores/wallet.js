import { defineStore } from "pinia";

const STORAGE_KEY = "flashpay.web.wallet-state.v1";
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
const DEFAULT_CHAIN_KEY = import.meta.env.VITE_DEFAULT_CHAIN_KEY || "tron-nile";
const DEFAULT_CHAIN_LABEL = import.meta.env.VITE_DEFAULT_CHAIN_LABEL || "TronNile";
const FALLBACK_CHAINS = [
  { key: "tron-mainnet", label: "Tron", chain: "tron", network: "mainnet", family: "tron", hostHint: "trongrid", explorerBaseUrl: "https://tronscan.org/#" },
  { key: "tron-nile", label: "TronNile", chain: "tron", network: "nile", family: "tron", hostHint: "nile", explorerBaseUrl: "https://nile.tronscan.org/#" },
];
let boundStore = null;
let boundAccountsChanged = null;
let boundChainChanged = null;

function toChainIdHex(chainId) {
  const numeric = Number(chainId);
  if (!Number.isFinite(numeric) || numeric <= 0) return "";
  return `0x${numeric.toString(16)}`;
}

function toTitleCase(value) {
  const text = String(value || "").trim();
  if (!text) return "";
  return text.charAt(0).toUpperCase() + text.slice(1);
}

function buildChainLabel(item) {
  const chain = String(item?.chain || "").trim().toLowerCase();
  const network = String(item?.network || "").trim().toLowerCase();
  if (chain === "tron" && network === "mainnet") return "Tron";
  if (chain === "tron" && network === "nile") return "TronNile";
  if (chain === "eth" && network === "sepolia") return "Ethereum Sepolia";
  if (chain === "eth" && network === "mainnet") return "Ethereum";
  return `${toTitleCase(chain)} ${toTitleCase(network)}`.trim() || DEFAULT_CHAIN_LABEL;
}

function normalizeChainOption(item) {
  return {
    key: `${String(item?.chain || "").trim().toLowerCase()}-${String(item?.network || "").trim().toLowerCase()}`,
    label: buildChainLabel(item),
    chain: String(item?.chain || "").trim().toLowerCase(),
    network: String(item?.network || "").trim().toLowerCase(),
    family: String(item?.family || item?.chain || "").trim().toLowerCase() || "tron",
    hostHint: String(item?.network || "").trim().toLowerCase(),
    chainIdHex: toChainIdHex(item?.chainId),
    explorerBaseUrl: String(item?.explorerBaseUrl || "").trim(),
  };
}

function safeReadStorage() {
  if (typeof window === "undefined") return null;
  try {
    return JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
  } catch (_error) {
    return null;
  }
}

function safeWriteStorage(payload) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
}

function shortenAddress(address) {
  const value = String(address || "").trim();
  if (!value) return "";
  if (value.length <= 12) return value;
  return `${value.slice(0, 6)}...${value.slice(-4)}`;
}

function detectChainKey(tronWeb) {
  const host = String(
    tronWeb?.fullNode?.host ||
      tronWeb?.eventServer?.host ||
      tronWeb?.defaultNode?.fullNode ||
      "",
  ).toLowerCase();
  if (host.includes("nile")) return "tron-nile";
  if (host) return "tron-mainnet";
  return "";
}

function detectEvmChainKey(chainIdHex) {
  const normalized = String(chainIdHex || "").trim().toLowerCase();
  if (!normalized) return "";
  const matched = FALLBACK_CHAINS.find((item) => String(item.chainIdHex || "").trim().toLowerCase() === normalized);
  return matched?.key || "";
}

function readEvmPassiveState(ethereum) {
  const walletAddress = String(ethereum?.selectedAddress || "").trim();
  const chainIdHex = String(ethereum?.chainId || "").trim().toLowerCase();
  return { walletAddress, chainIdHex };
}

function getChainByKey(chainKey, chainOptions = FALLBACK_CHAINS) {
  return chainOptions.find((item) => item.key === chainKey) || chainOptions.find((item) => item.key === DEFAULT_CHAIN_KEY) || chainOptions[0] || FALLBACK_CHAINS[0];
}

function unbindEthereumEvents() {
  if (typeof window === "undefined") return;
  const ethereum = window.ethereum;
  if (!ethereum?.removeListener) return;
  if (boundAccountsChanged) ethereum.removeListener("accountsChanged", boundAccountsChanged);
  if (boundChainChanged) ethereum.removeListener("chainChanged", boundChainChanged);
  boundStore = null;
  boundAccountsChanged = null;
  boundChainChanged = null;
}

function bindEthereumEvents(store) {
  if (typeof window === "undefined") return;
  const ethereum = window.ethereum;
  if (!ethereum?.on) return;
  if (boundStore === store && boundAccountsChanged && boundChainChanged) return;
  unbindEthereumEvents();
  boundStore = store;
  boundAccountsChanged = () => {
    Promise.resolve(store.syncWallet()).catch(() => {});
  };
  boundChainChanged = () => {
    Promise.resolve(store.syncWallet()).catch(() => {});
  };
  ethereum.on("accountsChanged", boundAccountsChanged);
  ethereum.on("chainChanged", boundChainChanged);
}

export const useWalletStore = defineStore("wallet", {
  state: () => ({
    hydrated: false,
    chainOptions: [],
    selectedChainKey: DEFAULT_CHAIN_KEY,
    detectedChainKey: "",
    manualDisconnected: false,
    providerReady: false,
    connected: false,
    address: "",
    shortAddress: "",
    lastError: "",
    paymentHistory: [],
    syncTimer: null,
  }),
  getters: {
    chains(state) {
      return Array.isArray(state.chainOptions) && state.chainOptions.length ? state.chainOptions : FALLBACK_CHAINS;
    },
    selectedChain(state) {
      return getChainByKey(state.selectedChainKey, this.chains);
    },
    detectedChain(state) {
      return this.chains.find((item) => item.key === state.detectedChainKey) || null;
    },
    currentChain(state) {
      return getChainByKey(state.detectedChainKey || state.selectedChainKey, this.chains);
    },
    currentChainLabel(state) {
      const active = getChainByKey(state.detectedChainKey || state.selectedChainKey, this.chains);
      return active?.label || DEFAULT_CHAIN_LABEL;
    },
    currentChainScope() {
      const active = this.currentChain;
      return {
        key: active?.key || DEFAULT_CHAIN_KEY,
        chain: String(active?.chain || "tron"),
        network: String(active?.network || "nile"),
        family: String(active?.family || "tron"),
      };
    },
    currentWalletHistory(state) {
      if (!state.address) return [];
      const current = state.address.toLowerCase();
      const activeChainKey = state.detectedChainKey || state.selectedChainKey || DEFAULT_CHAIN_KEY;
      return state.paymentHistory.filter((item) => {
        const payerMatches = String(item.payerAddress || "").toLowerCase() === current;
        const chainMatches = !item.chainKey || String(item.chainKey) === activeChainKey;
        return payerMatches && chainMatches;
      });
    },
  },
  actions: {
    persist() {
      safeWriteStorage({
        selectedChainKey: this.selectedChainKey,
        manualDisconnected: this.manualDisconnected,
        paymentHistory: this.paymentHistory,
      });
    },
    hydrate() {
      if (this.hydrated) return;
      const stored = safeReadStorage();
      if (stored?.selectedChainKey) {
        this.selectedChainKey = stored.selectedChainKey;
      }
      if (typeof stored?.manualDisconnected === "boolean") {
        this.manualDisconnected = stored.manualDisconnected;
      }
      if (Array.isArray(stored?.paymentHistory)) {
        this.paymentHistory = stored.paymentHistory;
      }
      this.hydrated = true;
    },
    setSelectedChain(chainKey) {
      if (!this.chains.some((item) => item.key === chainKey)) return;
      this.selectedChainKey = chainKey;
      this.persist();
      Promise.resolve(this.syncWallet()).catch(() => {});
    },
    async loadChainOptions() {
      if (typeof window === "undefined") return this.chains;
      try {
        const response = await fetch(`${String(API_BASE_URL).replace(/\/+$/, "")}/api/system/chains`, {
          method: "GET",
          headers: { Accept: "application/json" },
        });
        const payload = await response.json().catch(() => null);
        const items = Array.isArray(payload?.data?.items) ? payload.data.items : [];
        const normalized = items
          .map(normalizeChainOption)
          .filter((item) => item.key && item.chain && item.network);
        if (normalized.length) {
          this.chainOptions = normalized;
          if (!this.chains.some((item) => item.key === this.selectedChainKey)) {
            this.selectedChainKey = this.chains[0]?.key || DEFAULT_CHAIN_KEY;
            this.persist();
          }
        }
      } catch (_error) {
        if (!this.chainOptions.length) {
          this.chainOptions = [];
        }
      }
      return this.chains;
    },
    resetWalletState(providerReady = false, message = "") {
      this.providerReady = providerReady;
      this.connected = false;
      this.address = "";
      this.shortAddress = "";
      this.lastError = message;
    },
    disconnectWallet() {
      this.manualDisconnected = true;
      this.detectedChainKey = "";
      this.resetWalletState(Boolean(window?.tronLink || window?.tronWeb || window?.ethereum), "");
      this.persist();
    },
    async syncWallet(options = {}) {
      if (typeof window === "undefined") return;
      const interactive = options?.interactive === true;
      if (!interactive && this.manualDisconnected) {
        this.detectedChainKey = "";
        this.resetWalletState(Boolean(window?.tronLink || window?.tronWeb || window?.ethereum), "");
        return;
      }
      const selected = this.selectedChain;

      if (selected?.family === "evm") {
        const ethereum = window.ethereum;
        const providerReady = Boolean(ethereum);
        if (!providerReady) {
          this.detectedChainKey = "";
          this.resetWalletState(false, "未检测到 EVM 钱包");
          return;
        }

        let address = "";
        let chainIdHex = "";
        if (interactive) {
          const [accounts, chainId] = await Promise.all([
            ethereum.request({ method: "eth_accounts" }).catch(() => []),
            ethereum.request({ method: "eth_chainId" }).catch(() => ""),
          ]);
          address = String(Array.isArray(accounts) ? accounts[0] || "" : "").trim();
          chainIdHex = String(chainId || "").trim().toLowerCase();
        } else {
          const passive = readEvmPassiveState(ethereum);
          address = passive.walletAddress;
          chainIdHex = passive.chainIdHex;
        }

        this.providerReady = true;
        this.connected = Boolean(address);
        this.address = address;
        this.shortAddress = shortenAddress(address);
        this.detectedChainKey = detectEvmChainKey(chainIdHex) || this.chains.find((item) => String(item.chainIdHex || "").trim().toLowerCase() === String(chainIdHex || "").trim().toLowerCase())?.key || "";
        if (!this.connected) {
          this.lastError = "";
        } else if (this.detectedChainKey && this.detectedChainKey !== this.selectedChainKey) {
          this.lastError = "当前钱包网络与所选网络不一致，请先切换钱包网络";
        } else {
          this.lastError = "";
        }
        return;
      }

      const tronWeb = window.tronWeb;
      const providerReady = Boolean(window.tronLink || tronWeb);
      const address = String(tronWeb?.defaultAddress?.base58 || "").trim();
      this.providerReady = providerReady;
      this.connected = Boolean(address);
      this.address = address;
      this.shortAddress = shortenAddress(address);
      this.detectedChainKey = tronWeb ? detectChainKey(tronWeb) : "";
      if (!this.connected) {
        this.lastError = providerReady ? "" : "未检测到 TronLink";
      }
    },
    async connectWallet() {
      this.hydrate();
      if (typeof window === "undefined") return false;
      this.manualDisconnected = false;
      const selected = this.selectedChain;
      if (selected?.family === "evm") {
        const ethereum = window.ethereum;
        if (!ethereum) {
          this.detectedChainKey = "";
          this.resetWalletState(false, "未检测到 EVM 钱包，请先安装并解锁 MetaMask / OKX Wallet");
          throw new Error(this.lastError);
        }
        await ethereum.request({ method: "eth_requestAccounts" });
        await this.syncWallet({ interactive: true });
        if (!this.connected) {
          this.lastError = "钱包未返回地址，请在 EVM 钱包中确认连接";
          throw new Error(this.lastError);
        }
        if (this.detectedChainKey && this.detectedChainKey !== this.selectedChainKey) {
          throw new Error("当前钱包网络与所选网络不一致，请切换钱包网络后重试");
        }
        this.lastError = "";
        this.persist();
        return true;
      }

      const tronLink = window.tronLink;
      const tronWeb = window.tronWeb;
      if (!tronLink && !tronWeb) {
        this.detectedChainKey = "";
        this.resetWalletState(false, "未检测到 TronLink，请先安装并解锁钱包");
        throw new Error(this.lastError);
      }
      if (tronLink && typeof tronLink.request === "function") {
        await tronLink.request({ method: "tron_requestAccounts" });
      }
      await this.syncWallet();
      if (!this.connected) {
        this.lastError = "钱包未返回地址，请在 TronLink 中确认连接";
        throw new Error(this.lastError);
      }
      this.lastError = "";
      this.persist();
      return true;
    },
    async signMessage(message) {
      if (typeof window === "undefined") throw new Error("当前环境不支持钱包签名");
      const selected = this.selectedChain;
      if (selected?.family === "evm") {
        await this.connectWallet();
        const ethereum = window.ethereum;
        const address = String(this.address || "").trim();
        if (!ethereum || !address) throw new Error("未检测到可用的 EVM 钱包签名能力");
        return ethereum.request({
          method: "personal_sign",
          params: [message, address],
        });
      }
      await this.connectWallet();
      const tronWeb = window.tronWeb || window.tronLink?.tronWeb;
      if (!tronWeb?.trx) throw new Error("未检测到可用的 tronWeb 签名能力");
      if (typeof tronWeb.trx.signMessageV2 === "function") {
        return tronWeb.trx.signMessageV2(message);
      }
      if (typeof tronWeb.trx.sign === "function") {
        return tronWeb.trx.sign(message);
      }
      throw new Error("当前钱包不支持消息签名");
    },
    startAutoSync() {
      if (typeof window === "undefined") return;
      this.stopAutoSync();
      bindEthereumEvents(this);
      this.syncWallet();
      this.syncTimer = window.setInterval(() => {
        this.syncWallet();
      }, 2500);
    },
    stopAutoSync() {
      if (typeof window === "undefined") return;
      unbindEthereumEvents();
      if (this.syncTimer) {
        window.clearInterval(this.syncTimer);
        this.syncTimer = null;
      }
    },
    recordPayment(entry) {
      const normalized = {
        id: `${entry.serialNo || entry.txid || Date.now()}`,
        title: String(entry.title || "链上支付"),
        chainKey: String(entry.chainKey || this.currentChainScope.key || ""),
        serialNo: String(entry.serialNo || ""),
        token: String(entry.token || "TRX"),
        amountDisplay: String(entry.amountDisplay || ""),
        txid: String(entry.txid || ""),
        payerAddress: String(entry.payerAddress || this.address || ""),
        recipient: String(entry.recipient || ""),
        projectId: String(entry.projectId || ""),
        status: String(entry.status || "confirmed"),
        source: String(entry.source || "pay"),
        paidAt: String(entry.paidAt || new Date().toISOString()),
      };

      const existingIndex = this.paymentHistory.findIndex((item) => {
        if (normalized.txid && item.txid) return item.txid === normalized.txid;
        return item.serialNo && normalized.serialNo && item.serialNo === normalized.serialNo;
      });

      if (existingIndex >= 0) {
        this.paymentHistory.splice(existingIndex, 1, {
          ...this.paymentHistory[existingIndex],
          ...normalized,
        });
      } else {
        this.paymentHistory.unshift(normalized);
      }

      this.paymentHistory = this.paymentHistory.slice(0, 50);
      this.persist();
    },
  },
});
