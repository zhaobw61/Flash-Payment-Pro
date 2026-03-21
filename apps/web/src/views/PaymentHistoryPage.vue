<script setup>
import axios from "axios";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";
import AddressToggleValue from "../components/AddressToggleValue.vue";
import CopyTextValue from "../components/CopyTextValue.vue";
import { useWalletStore } from "../stores/wallet";
import { buildTronAddressCandidates } from "../utils/tron-address";

const walletStore = useWalletStore();
const loading = ref(false);
const remoteHistory = ref([]);
const authState = ref("idle");
const queryMode = ref("signed");
const loadError = ref("");
const tokenOptions = ref([]);

const history = computed(() => mapHistoryItems(remoteHistory.value));
const walletLabel = computed(() => walletStore.shortAddress || "未连接钱包");

function formatUnits(raw, decimals = 6) {
  const text = String(raw ?? "").trim();
  if (!/^\d+$/.test(text)) return text || "-";
  const unit = Math.max(0, Number(decimals || 0));
  if (unit === 0) return text;
  const digits = text.padStart(unit + 1, "0");
  const intPart = digits.slice(0, -unit).replace(/^0+(?=\d)/, "");
  const fracPart = digits.slice(-unit).replace(/0+$/, "");
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

function inferTokenMeta(item) {
  const raw = String(item?.token || "").trim();
  const upper = raw.toUpperCase();
  const lower = raw.toLowerCase();
  const options = tokenOptions.value || [];
  if (
    !raw ||
    upper === "TRX" ||
    lower === "0x0000000000000000000000000000000000000000" ||
    lower === "410000000000000000000000000000000000000000"
  ) {
    return options.find((token) => token.isNative || String(token.code || "").toUpperCase() === "TRX") || { code: "TRX", decimals: 6 };
  }

  const byCode = options.find((token) => String(token.code || "").toUpperCase() === upper);
  if (byCode) return byCode;

  const tokenCandidates = new Set(buildTronAddressCandidates(raw).map((value) => value.toLowerCase()));
  const byAddress = options.find((token) => {
    const contractAddress = String(token.contractAddress || "").trim();
    if (!contractAddress) return false;
    return buildTronAddressCandidates(contractAddress).some((value) => tokenCandidates.has(value.toLowerCase()));
  });
  if (byAddress) return byAddress;

  return {
    code: raw.length > 16 ? `${raw.slice(0, 6)}...${raw.slice(-4)}` : raw,
    decimals: 6,
  };
}

function mapHistoryItems(items = []) {
  return items.map((item) => ({
    ...item,
    title: item.merchantOrderNo || item.orderId || item.paymentId || "链上支付",
    tokenDisplay: inferTokenMeta(item).code,
    amountDisplay: item.amount ? `${formatUnits(item.amount, inferTokenMeta(item).decimals)} ${inferTokenMeta(item).code}` : "-",
    serialNo: item.merchantOrderNo || "",
    paidAt: item.confirmedAt || item.createdAt || "",
    txid: item.txHash || "",
  }));
}

function formatPaidAt(value) {
  if (!value) return "-";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
}

async function connectWallet() {
  try {
    await walletStore.connectWallet();
    await loadHistory(true);
  } catch (_error) {}
}

async function loadHistory(forceSign = false) {
  if (!walletStore.address) {
    remoteHistory.value = [];
    loadError.value = "";
    return;
  }
  loading.value = true;
  loadError.value = "";
  try {
    authState.value = "signing";
    const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
    const challengeResp = await axios.post(`${apiBase}/api/public/payments/history/challenge`, {
      walletAddress: walletStore.address,
      chain: "tron",
    });
    const challenge = String(challengeResp?.data?.data?.challenge || "");
    if (!challenge) throw new Error("获取签名挑战失败");

    const signature = await walletStore.signMessage(challenge);
    authState.value = "querying";

    const { data } = await axios.post(
      `${apiBase}/api/public/payments/history/query`,
      {
        walletAddress: walletStore.address,
        chain: "tron",
        message: challenge,
        signature,
        page: 1,
        pageSize: 50,
      },
      { timeout: 10000 },
    );
    remoteHistory.value = data?.data?.items || [];
    queryMode.value = "signed";
  } catch (error) {
    if (forceSign) {
      remoteHistory.value = [];
      loadError.value = String(error?.response?.data?.message || error?.message || "签名查询失败");
    } else {
      try {
        authState.value = "querying";
        const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
        const { data } = await axios.get(`${apiBase}/api/public/payments/history`, {
          params: {
            payer: walletStore.address,
            page: 1,
            pageSize: 50,
          },
          timeout: 10000,
        });
        remoteHistory.value = data?.data?.items || [];
        queryMode.value = "fallback";
        loadError.value = "签名查询暂时失败，已切换为兼容模式展示支付记录。";
      } catch (fallbackError) {
        remoteHistory.value = [];
        queryMode.value = "signed";
        loadError.value = String(
          fallbackError?.response?.data?.message ||
            error?.response?.data?.message ||
            fallbackError?.message ||
            error?.message ||
            "支付记录加载失败",
        );
      }
    }
  } finally {
    authState.value = "idle";
    loading.value = false;
  }
}

async function loadTokenOptions() {
  try {
    const apiBase = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";
    const { data } = await axios.get(`${apiBase}/api/system/tokens`, { timeout: 10000 });
    tokenOptions.value = data?.data?.items || [];
  } catch (_error) {
    tokenOptions.value = [];
  }
}

onMounted(() => {
  walletStore.hydrate();
  walletStore.startAutoSync();
  loadTokenOptions();
  loadHistory();
});

watch(() => walletStore.address, loadHistory);
</script>

<template>
  <section class="history-shell">
    <header class="history-hero">
      <p class="history-tag">PAYMENT HISTORY</p>
      <h1>我的支付记录</h1>
      <p>
        当前钱包：{{ walletLabel }}。
        这里展示的是当前浏览器中，由已连接钱包发起并完成的支付记录。
      </p>
      <div class="history-hero-actions">
        <button class="hero-btn hero-btn-primary" type="button" @click="connectWallet">
          {{ walletStore.connected ? "重新同步钱包" : "连接 TronLink" }}
        </button>
        <RouterLink class="hero-btn" to="/docs-center#quickstart">查看接入文档</RouterLink>
      </div>
      <p v-if="loadError" class="history-inline-note">
        {{ loadError }}
      </p>
      <p v-else-if="history.length && queryMode === 'fallback'" class="history-inline-note">
        当前为兼容查询模式，记录已按钱包地址从公共支付历史服务返回。
      </p>
    </header>

    <div v-if="!walletStore.connected" class="history-empty">
      <h2>先连接钱包，再查看你的支付历史</h2>
      <p>连接后会自动按钱包地址过滤当前浏览器中保存的支付记录。</p>
    </div>

    <div v-else-if="loading" class="history-empty">
      <h2>正在加载支付记录</h2>
      <p v-if="authState === 'signing'">正在请求签名，请在钱包中确认，用于证明这个地址属于你。</p>
      <p v-else>我们正在从签名保护的支付历史服务中查询当前钱包地址的链上支付记录。</p>
    </div>

    <div v-else-if="!history.length" class="history-empty">
      <h2>这个钱包暂时还没有支付记录</h2>
      <p>如果这是新钱包或历史数据尚未被监听入库，这里会暂时为空。</p>
    </div>

    <div v-else class="history-list">
      <article v-for="item in history" :key="item.id" class="history-card">
        <div class="history-card-top">
          <div>
            <p class="history-card-tag">{{ item.tokenDisplay }}</p>
            <h2>{{ item.title }}</h2>
          </div>
          <span class="history-status">{{ item.status }}</span>
        </div>

        <div class="history-card-grid">
          <div>
            <label>支付金额</label>
            <span>{{ item.amountDisplay }}</span>
          </div>
          <div>
            <label>订单号</label>
            <span>{{ item.serialNo || "-" }}</span>
          </div>
          <div>
            <label>支付时间</label>
            <span>{{ formatPaidAt(item.paidAt) }}</span>
          </div>
          <div>
            <label>收款地址</label>
            <AddressToggleValue :value="item.recipient || ''" short />
          </div>
          <div class="history-wide">
            <label>交易 Hash</label>
            <CopyTextValue :value="item.txid || '-'" />
          </div>
        </div>
      </article>
    </div>
  </section>
</template>
