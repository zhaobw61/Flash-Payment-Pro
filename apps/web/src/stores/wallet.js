import { defineStore } from "pinia";

const STORAGE_KEY = "flashpay.web.wallet-state.v1";
const CHAINS = [
  { key: "tron-mainnet", label: "Tron", hostHint: "trongrid" },
  { key: "tron-nile", label: "TronNile", hostHint: "nile" },
];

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

export const useWalletStore = defineStore("wallet", {
  state: () => ({
    hydrated: false,
    selectedChainKey: "tron-nile",
    detectedChainKey: "",
    providerReady: false,
    connected: false,
    address: "",
    shortAddress: "",
    lastError: "",
    paymentHistory: [],
    syncTimer: null,
  }),
  getters: {
    chains: () => CHAINS,
    selectedChain(state) {
      return CHAINS.find((item) => item.key === state.selectedChainKey) || CHAINS[1];
    },
    detectedChain(state) {
      return CHAINS.find((item) => item.key === state.detectedChainKey) || null;
    },
    currentChainLabel(state) {
      const active = CHAINS.find((item) => item.key === state.detectedChainKey || item.key === state.selectedChainKey);
      return active?.label || "TronNile";
    },
    currentWalletHistory(state) {
      if (!state.address) return [];
      const current = state.address.toLowerCase();
      return state.paymentHistory.filter((item) => String(item.payerAddress || "").toLowerCase() === current);
    },
  },
  actions: {
    persist() {
      safeWriteStorage({
        selectedChainKey: this.selectedChainKey,
        paymentHistory: this.paymentHistory,
      });
    },
    hydrate() {
      if (this.hydrated) return;
      const stored = safeReadStorage();
      if (stored?.selectedChainKey) {
        this.selectedChainKey = stored.selectedChainKey;
      }
      if (Array.isArray(stored?.paymentHistory)) {
        this.paymentHistory = stored.paymentHistory;
      }
      this.hydrated = true;
    },
    setSelectedChain(chainKey) {
      if (!CHAINS.some((item) => item.key === chainKey)) return;
      this.selectedChainKey = chainKey;
      this.persist();
    },
    async syncWallet() {
      if (typeof window === "undefined") return;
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
      const tronLink = window.tronLink;
      const tronWeb = window.tronWeb;
      if (!tronLink && !tronWeb) {
        this.providerReady = false;
        this.connected = false;
        this.lastError = "未检测到 TronLink，请先安装并解锁钱包";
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
      return true;
    },
    async signMessage(message) {
      if (typeof window === "undefined") throw new Error("当前环境不支持钱包签名");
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
      this.syncWallet();
      this.syncTimer = window.setInterval(() => {
        this.syncWallet();
      }, 2500);
    },
    stopAutoSync() {
      if (typeof window === "undefined") return;
      if (this.syncTimer) {
        window.clearInterval(this.syncTimer);
        this.syncTimer = null;
      }
    },
    recordPayment(entry) {
      const normalized = {
        id: `${entry.serialNo || entry.txid || Date.now()}`,
        title: String(entry.title || "链上支付"),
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
