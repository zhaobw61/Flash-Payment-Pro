<script setup>
import axios from "axios";
import QRCode from "qrcode";
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { useWalletStore } from "../stores/wallet";
import { copyTextSafe } from "../utils/clipboard";

const walletStore = useWalletStore();

const form = reactive({
  apiBase: import.meta.env.VITE_API_BASE_URL || "http://localhost:3000",
  merchantWallet: "TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj",
  merchantChain: "tron",
  projectId: "",
  webhookUrl: "",
  webhookSecret: "step1_secret",
  merchantOrderNo: "",
  amount: "10",
  token: "TRX",
  fixedLinkName: "苹果 10 元/斤",
  orderId: "",
  txid: "",
});

const loading = ref(false);
const logs = ref([]);
const payParams = ref(null);
const signature = ref("");
const paymentUrl = ref("");
const fixedCheckoutUrl = ref("");
const fixedCheckoutQrDataUrl = ref("");
const qrDataUrl = ref("");
const currentPanel = ref("order");
const pollIntervalMs = ref(5000);
const polling = ref(false);
const tokenOptions = ref([]);
const tokenLoading = ref(false);
const fixedLinkId = ref("");
const fixedHint = ref("");
let pollTimer = null;
const activeChain = computed(() => walletStore.currentChainScope);
const activeChainLabel = computed(() => walletStore.currentChainLabel || "TronNile");

const orderActions = [
  { key: "createProject", label: "1. 创建项目" },
  { key: "setWebhook", label: "2. 配置 Webhook" },
  { key: "createOrder", label: "3. 创建订单" },
  { key: "queryStatus", label: "4. 查订单状态" },
  { key: "startPolling", label: "5. 开始轮询" },
  { key: "stopPolling", label: "6. 停止轮询" },
];

const paymentLinkDisplay = computed(() => {
  if (!paymentUrl.value) return "";
  const apiBase = encodeURIComponent(form.apiBase.trim() || "http://localhost:3000");
  if (paymentUrl.value.startsWith("http")) {
    const join = paymentUrl.value.includes("?") ? "&" : "?";
    return `${paymentUrl.value}${join}apiBase=${apiBase}`;
  }
  const join = paymentUrl.value.includes("?") ? "&" : "?";
  return `${window.location.origin}${paymentUrl.value}${join}apiBase=${apiBase}`;
});

function pushLog(title, payload) {
  logs.value.unshift({
    title,
    time: new Date().toLocaleString(),
    payload,
  });
}

function requestClient() {
  return axios.create({
    baseURL: form.apiBase.trim().replace(/\/+$/, ""),
    timeout: 15000,
  });
}

function merchantHeaders() {
  return {
    "x-merchant-wallet": form.merchantWallet.trim(),
    "x-merchant-chain": activeChain.value.chain || form.merchantChain.trim() || "tron",
  };
}

async function loadTokenOptions() {
  const client = requestClient();
  tokenLoading.value = true;
  try {
    const { data } = await client.get("/api/system/tokens", {
      params: {
        includeInactive: true,
        chain: activeChain.value.chain,
        network: activeChain.value.network,
      },
    });
    if (data.code !== 0) throw new Error(data.message || "加载代币失败");
    tokenOptions.value = Array.isArray(data?.data?.items) ? data.data.items : [];

    const activeCodes = tokenOptions.value.filter((item) => item.status === "active").map((item) => item.code);
    if (!activeCodes.includes(form.token)) {
      form.token = activeCodes.includes("TRX") ? "TRX" : (activeCodes[0] || "");
    }
    pushLog("加载代币配置成功", {
      chain: activeChain.value.chain,
      network: activeChain.value.network,
      count: tokenOptions.value.length,
    });
  } finally {
    tokenLoading.value = false;
  }
}

const activeTokenOptions = computed(() => tokenOptions.value.filter((item) => item.status === "active"));
const selectedTokenOption = computed(() => {
  return tokenOptions.value.find((item) => String(item.code).toUpperCase() === String(form.token).toUpperCase()) || null;
});

const fixedCheckoutDisplay = computed(() => {
  if (!fixedCheckoutUrl.value) return "";
  const apiBase = encodeURIComponent(form.apiBase.trim() || "http://localhost:3000");
  const join = fixedCheckoutUrl.value.includes("?") ? "&" : "?";
  return `${window.location.origin}${fixedCheckoutUrl.value}${join}apiBase=${apiBase}`;
});

function ensureMerchantOrderNo() {
  if (!form.merchantOrderNo.trim()) {
    form.merchantOrderNo = `MO-${Date.now()}`;
  }
}

function parseSignatureFromPayUrl(url) {
  const query = url?.split("?")[1] || "";
  const params = new URLSearchParams(query);
  return params.get("signature") || "";
}

async function refreshQrCode() {
  if (!paymentLinkDisplay.value) {
    qrDataUrl.value = "";
    return;
  }
  qrDataUrl.value = await QRCode.toDataURL(paymentLinkDisplay.value, {
    width: 240,
    margin: 1,
  });
}

async function refreshFixedQrCode() {
  if (!fixedCheckoutDisplay.value) {
    fixedCheckoutQrDataUrl.value = "";
    return;
  }
  fixedCheckoutQrDataUrl.value = await QRCode.toDataURL(fixedCheckoutDisplay.value, {
    width: 240,
    margin: 1,
  });
}

async function createProject() {
  const client = requestClient();
  const { data } = await client.post(
    "/api/projects",
    {
      name: `验收项目-${new Date().toISOString().slice(11, 19)}`,
      mode: "shared",
      chain: activeChain.value.chain,
      network: activeChain.value.network,
    },
    { headers: merchantHeaders() },
  );

  if (data.code !== 0) throw new Error(data.message || "创建项目失败");
  form.projectId = data.data.projectId;
  pushLog("创建项目成功", data);
}

async function setWebhook() {
  if (!form.projectId.trim()) throw new Error("请先填写 projectId");
  if (!form.webhookUrl.trim()) throw new Error("请先填写 webhookUrl");

  const client = requestClient();
  const { data } = await client.post(
    `/api/projects/${form.projectId}/webhook`,
    {
      url: form.webhookUrl.trim(),
      secret: form.webhookSecret.trim(),
      enabled: true,
    },
    { headers: merchantHeaders() },
  );

  if (data.code !== 0) throw new Error(data.message || "配置 webhook 失败");
  pushLog("配置 Webhook 成功", data);
}

async function createOrder() {
  if (!form.projectId.trim()) throw new Error("请先填写 projectId");
  ensureMerchantOrderNo();
  if (!form.token) throw new Error("请先选择代币");

  const selected = selectedTokenOption.value;
  if (!selected || selected.status !== "active") {
    throw new Error("当前选择的代币未启用，请选择可用代币");
  }

  const client = requestClient();
  const { data } = await client.post(
    "/api/orders",
    {
      projectId: form.projectId.trim(),
      merchantOrderNo: form.merchantOrderNo.trim(),
      amount: String(form.amount || "10"),
      token: selected.code,
      tokenAddress: selected.contractAddress || "",
    },
    { headers: merchantHeaders() },
  );

  if (data.code !== 0) throw new Error(data.message || "创建订单失败");
  form.orderId = data.data.orderId;
  payParams.value = data.data.payParams;
  paymentUrl.value = data.data.paymentUrl || "";
  signature.value = data.data.signature || parseSignatureFromPayUrl(paymentUrl.value);
  await refreshQrCode();
  pushLog("创建订单成功", data);
}

async function createFixedLink() {
  if (!form.projectId.trim()) throw new Error("请先填写 projectId");
  if (!form.token) throw new Error("请先选择代币");
  const selected = selectedTokenOption.value;
  if (!selected || selected.status !== "active") {
    throw new Error("当前选择的代币未启用，请选择可用代币");
  }

  const client = requestClient();
  const { data } = await client.post(
    "/api/payment-links",
    {
      projectId: form.projectId.trim(),
      name: form.fixedLinkName.trim() || `固定收款-${form.amount}`,
      amount: String(form.amount || "10"),
      token: selected.code,
      tokenAddress: selected.contractAddress || "",
      inWallet: true,
      lang: "zh",
    },
    { headers: merchantHeaders() },
  );
  if (data.code !== 0) throw new Error(data.message || "创建固定收款码失败");

  fixedLinkId.value = String(data?.data?.paymentLinkId || "");
  const fallbackCheckout = fixedLinkId.value ? `/fixed-pay/${fixedLinkId.value}` : "";
  fixedCheckoutUrl.value = String(data?.data?.checkoutUrl || fallbackCheckout);
  await refreshFixedQrCode();
  fixedHint.value = "固定收款码已更新";
  pushLog("创建固定收款码成功", data);
}

async function copyText(value, label) {
  const text = String(value || "").trim();
  if (!text) throw new Error(`${label}为空`);
  const ok = await copyTextSafe(text);
  if (!ok) throw new Error(`${label}复制失败，请手动复制`);
  pushLog("复制成功", { label, value: text });
}

async function copyFixedCheckout() {
  try {
    await copyText(fixedCheckoutDisplay.value, "固定收款链接");
    fixedHint.value = "固定收款链接已复制";
  } catch (error) {
    fixedHint.value = error.message;
    pushLog("复制失败", { message: error.message });
  }
}

function openFixedCheckout() {
  if (!fixedCheckoutDisplay.value) return;
  window.open(fixedCheckoutDisplay.value, "_blank", "noopener,noreferrer");
}

async function createFixedLinkAndOpen() {
  loading.value = true;
  fixedHint.value = "";
  try {
    await createFixedLink();
    openFixedCheckout();
  } catch (error) {
    fixedHint.value = error.message || "创建固定收款码失败";
    pushLog("创建固定收款码失败", { message: error.message });
  } finally {
    loading.value = false;
  }
}

async function pay() {
  if (!payParams.value) throw new Error("请先创建订单");
  if (!signature.value) throw new Error("缺少 signature");

  const client = requestClient();
  const tokenCode = String(payParams.value.token || "").toUpperCase();
  const tokenForPay = tokenCode === "TRX" ? "TRX" : (payParams.value.tokenAddress || payParams.value.token);
  const callValue = tokenCode === "TRX" ? Number(payParams.value.amount) : 0;
  const { data } = await client.post("/api/tron/contracts/shared/pay", {
    contractAddress: payParams.value.contractAddress,
    projectId: payParams.value.projectId,
    recipient: payParams.value.recipient,
    token: tokenForPay,
    tokenAddress: payParams.value.tokenAddress || "",
    amount: Number(payParams.value.amount),
    serialNo: payParams.value.serialNo,
    deadline: Number(payParams.value.deadline),
    signature: signature.value,
    callValue,
  });

  if (data.code !== 0) throw new Error(data.message || "发起支付失败");
  form.txid = data.data.txid;
  pushLog("链上支付已发起", data);
}

async function queryStatus() {
  if (!form.orderId.trim()) throw new Error("请先创建订单");
  const client = requestClient();
  const { data } = await client.get(`/api/orders/${form.orderId.trim()}/status`, {
    headers: merchantHeaders(),
  });
  if (data.code !== 0) throw new Error(data.message || "查询订单状态失败");
  pushLog("订单状态查询", data);
  return data;
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  polling.value = false;
  pushLog("自动轮询", { message: "已停止" });
}

async function pollOnce() {
  const txOk = true;
  const status = await queryStatus();
  const orderOk = status?.data?.status === "confirmed";
  if (txOk && orderOk) {
    pushLog("自动轮询", { message: "交易与订单均已成功，自动停止轮询" });
    stopPolling();
  }
}

async function startPolling() {
  if (polling.value) return;
  if (!form.orderId.trim()) {
    throw new Error("请先确保已有 orderId");
  }
  polling.value = true;
  pushLog("自动轮询", { message: `已启动，间隔 ${pollIntervalMs.value}ms` });

  try {
    await pollOnce();
  } catch (error) {
    pushLog("自动轮询首次执行失败", { message: error.message });
  }

  pollTimer = setInterval(async () => {
    try {
      await pollOnce();
    } catch (error) {
      pushLog("自动轮询失败", { message: error.message });
    }
  }, Number(pollIntervalMs.value || 5000));
}

const handlers = {
  createProject,
  setWebhook,
  createOrder,
  queryStatus,
  startPolling,
  stopPolling,
};

async function runOrderAction(key) {
  loading.value = true;
  try {
    await handlers[key]();
    await nextTick();
  } catch (error) {
    pushLog("操作失败", { message: error.message });
  } finally {
    loading.value = false;
  }
}

onBeforeUnmount(() => {
  if (pollTimer) clearInterval(pollTimer);
});

onMounted(() => {
  walletStore.hydrate();
  form.merchantChain = activeChain.value.chain;
  loadTokenOptions().catch((error) => {
    pushLog("加载代币配置失败", { message: error.message });
  });
});

watch(
  () => activeChain.value.key,
  () => {
    form.merchantChain = activeChain.value.chain;
    loadTokenOptions().catch((error) => {
      pushLog("加载代币配置失败", { message: error.message });
    });
  },
);
</script>

<template>
  <section class="space-y-4">
    <div class="grid gap-4 lg:grid-cols-2">
      <div class="card">
        <h2 class="card-title">基础配置</h2>
        <div class="grid gap-3">
          <label class="field"><span>API Base</span><input v-model="form.apiBase" /></label>
          <label class="field"><span>Merchant Wallet</span><input v-model="form.merchantWallet" /></label>
          <label class="field"><span>Merchant Chain</span><input :value="activeChain.chain" readonly /></label>
          <label class="field"><span>Merchant Network</span><input :value="activeChain.network" readonly /></label>
          <label class="field"><span>Project ID</span><input v-model="form.projectId" /></label>
        </div>
        <p class="muted">当前联调网络跟随顶部钱包网络选择：{{ activeChainLabel }}</p>
      </div>

      <div class="card">
        <h2 class="card-title">订单与回调</h2>
        <div class="grid gap-3">
          <label class="field"><span>Webhook URL</span><input v-model="form.webhookUrl" /></label>
          <label class="field"><span>Webhook Secret</span><input v-model="form.webhookSecret" /></label>
          <label v-if="currentPanel === 'order'" class="field"><span>Merchant Order No</span><input v-model="form.merchantOrderNo" /></label>
          <label v-if="currentPanel === 'fixed'" class="field"><span>固定收款名称</span><input v-model="form.fixedLinkName" /></label>
          <label class="field">
            <span>代币</span>
            <select v-model="form.token" :disabled="tokenLoading || activeTokenOptions.length === 0">
              <option
                v-for="item in tokenOptions"
                :key="item.code"
                :value="item.code"
                :disabled="item.status !== 'active'"
              >
                {{ item.code }} · {{ item.name }}{{ item.status !== "active" ? "（未启用）" : "" }}
              </option>
            </select>
          </label>
          <label class="field">
            <span>Amount ({{ form.token || "-" }})</span>
            <input v-model="form.amount" type="number" step="0.000001" />
          </label>
          <p class="muted">
            <template v-if="selectedTokenOption">
              合约地址：{{ selectedTokenOption.contractAddress }} · 精度：{{ selectedTokenOption.decimals }}
            </template>
            <template v-else>请先加载并选择代币配置</template>
          </p>
        </div>
      </div>
    </div>

    <div class="card">
      <div class="mb-3 flex flex-wrap gap-2">
        <button class="action-btn" :class="{ 'opacity-100': currentPanel === 'order', 'opacity-70': currentPanel !== 'order' }" @click="currentPanel = 'order'">
          订单联调
        </button>
        <button class="action-btn" :class="{ 'opacity-100': currentPanel === 'fixed', 'opacity-70': currentPanel !== 'fixed' }" @click="currentPanel = 'fixed'">
          固定收款
        </button>
      </div>
      <h2 class="card-title">{{ currentPanel === "order" ? "按单支付动作" : "固定收款说明" }}</h2>
      <div class="mb-3 grid gap-3 md:grid-cols-3">
        <label class="field">
          <span>轮询间隔(ms)</span>
          <input v-model.number="pollIntervalMs" type="number" min="1000" step="500" />
        </label>
        <label class="field md:col-span-2">
          <span>轮询状态</span>
          <input :value="polling ? '运行中' : '未启动'" readonly />
        </label>
      </div>
      <div v-if="currentPanel === 'order'" class="flex flex-wrap gap-2">
        <button
          v-for="item in orderActions"
          :key="item.key"
          class="action-btn"
          :disabled="
            loading ||
            (item.key === 'createOrder' && activeTokenOptions.length === 0) ||
            (item.key === 'startPolling' && polling) ||
            (item.key === 'stopPolling' && !polling)
          "
          @click="runOrderAction(item.key)"
        >
          {{ item.label }}
        </button>
      </div>
      <p v-else class="text-sm muted">固定收款模式只需要创建固定收款码，买家每次进入会自动创建新订单并支付。</p>
    </div>

    <div v-if="currentPanel === 'order'" class="grid gap-4 lg:grid-cols-3">
      <div class="card lg:col-span-2">
        <h2 class="card-title">当前支付参数</h2>
        <div class="grid gap-3 md:grid-cols-2">
          <label class="field"><span>Order ID</span><input v-model="form.orderId" /></label>
          <label class="field"><span>TxID</span><input v-model="form.txid" /></label>
        </div>
        <label class="field mt-3">
          <span>Signature</span>
          <textarea v-model="signature" rows="3" />
        </label>
        <label class="field mt-3">
          <span>支付链接</span>
          <textarea :value="paymentLinkDisplay" rows="3" readonly />
        </label>
        <div class="mt-3">
          <a v-if="paymentLinkDisplay" :href="paymentLinkDisplay" target="_blank" rel="noreferrer" class="action-btn">
            打开支付页
          </a>
          <button v-if="paymentLinkDisplay" class="ml-2 action-btn" @click="pay">服务端发起支付</button>
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">支付二维码</h2>
        <div class="qr-wrap">
          <img v-if="qrDataUrl" :src="qrDataUrl" alt="pay qrcode" class="h-56 w-56 rounded-lg ring-1 ring-slate-200" />
          <p v-else class="text-sm muted">创建订单后自动生成二维码</p>
        </div>
      </div>
    </div>

    <div v-if="currentPanel === 'fixed'" class="grid gap-4 lg:grid-cols-3">
      <div class="card lg:col-span-2">
        <h2 class="card-title">固定金额收款码</h2>
        <div class="mb-3 flex flex-wrap gap-2">
          <button
            class="action-btn"
            :disabled="loading || activeTokenOptions.length === 0"
            @click="createFixedLinkAndOpen"
          >
            创建并打开固定收款页
          </button>
          <a
            v-if="fixedCheckoutDisplay"
            class="action-btn"
            :href="fixedCheckoutDisplay"
            target="_blank"
            rel="noreferrer"
          >
            打开固定收款页
          </a>
          <button v-if="fixedCheckoutDisplay" class="action-btn" @click="copyFixedCheckout">
            复制固定收款链接
          </button>
        </div>
        <label class="field">
          <span>固定收款入口</span>
          <textarea :value="fixedCheckoutDisplay" rows="3" readonly />
        </label>
        <p v-if="fixedLinkId" class="mt-2 muted">支付链接ID：{{ fixedLinkId }}</p>
        <p v-if="fixedHint" class="mt-1 text-xs" :class="fixedHint.includes('失败') ? 'text-rose-600' : 'text-emerald-600'">
          {{ fixedHint }}
        </p>
        <p class="mt-2 muted">这个链接可长期展示，每次买家打开都会创建新订单，金额固定为当前填写值。</p>
      </div>
      <div class="card">
        <h2 class="card-title">固定收款二维码</h2>
        <div class="qr-wrap">
          <img
            v-if="fixedCheckoutQrDataUrl"
            :src="fixedCheckoutQrDataUrl"
            alt="fixed pay qrcode"
            class="h-56 w-56 rounded-lg ring-1 ring-slate-200"
          />
          <p v-else class="text-sm muted">点击“创建固定收款码”后生成</p>
        </div>
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">响应日志</h2>
      <div class="space-y-2">
        <article v-for="(item, idx) in logs" :key="idx" class="log-item">
          <p class="mb-2 muted">{{ item.time }} · {{ item.title }}</p>
          <pre>{{ JSON.stringify(item.payload, null, 2) }}</pre>
        </article>
      </div>
    </div>
  </section>
</template>
