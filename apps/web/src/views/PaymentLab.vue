<script setup>
import axios from "axios";
import QRCode from "qrcode";
import { computed, nextTick, onBeforeUnmount, reactive, ref } from "vue";

const form = reactive({
  apiBase: "http://localhost:3000",
  merchantWallet: "TKdQiH76JBQuUnhA8Ak8D8w2YWhR7xeWdj",
  merchantChain: "tron",
  projectId: "",
  webhookUrl: "",
  webhookSecret: "step1_secret",
  merchantOrderNo: "",
  amount: "10",
  orderId: "",
  txid: "",
});

const loading = ref(false);
const logs = ref([]);
const payParams = ref(null);
const signature = ref("");
const paymentUrl = ref("");
const qrDataUrl = ref("");
const pollIntervalMs = ref(5000);
const polling = ref(false);
let pollTimer = null;

const quickActions = [
  { key: "createProject", label: "1. 创建项目" },
  { key: "setWebhook", label: "2. 配置 Webhook" },
  { key: "createOrder", label: "3. 创建订单" },
  { key: "pay", label: "4. 发起支付" },
  { key: "queryTx", label: "5. 查交易回执" },
  { key: "queryStatus", label: "6. 查订单状态" },
  { key: "queryDelivery", label: "7. 查 Webhook 记录" },
  { key: "startPolling", label: "8. 开始轮询" },
  { key: "stopPolling", label: "9. 停止轮询" },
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
    "x-merchant-chain": form.merchantChain.trim() || "tron",
  };
}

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

async function createProject() {
  const client = requestClient();
  const { data } = await client.post(
    "/api/projects",
    {
      name: `验收项目-${new Date().toISOString().slice(11, 19)}`,
      mode: "shared",
      chain: "tron",
      network: "nile",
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

  const client = requestClient();
  const { data } = await client.post(
    "/api/orders",
    {
      projectId: form.projectId.trim(),
      merchantOrderNo: form.merchantOrderNo.trim(),
      amount: String(form.amount || "10"),
      token: "TRX",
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

async function pay() {
  if (!payParams.value) throw new Error("请先创建订单");
  if (!signature.value) throw new Error("缺少 signature");

  const client = requestClient();
  const { data } = await client.post("/api/tron/contracts/shared/pay", {
    contractAddress: payParams.value.contractAddress,
    projectId: payParams.value.projectId,
    recipient: payParams.value.recipient,
    token: payParams.value.token,
    amount: Number(payParams.value.amount),
    serialNo: payParams.value.serialNo,
    deadline: Number(payParams.value.deadline),
    signature: signature.value,
    callValue: Number(payParams.value.amount),
  });

  if (data.code !== 0) throw new Error(data.message || "发起支付失败");
  form.txid = data.data.txid;
  pushLog("链上支付已发起", data);
}

async function queryTx() {
  if (!form.txid.trim()) throw new Error("请先发起支付或填入 txid");
  const client = requestClient();
  const { data } = await client.get(`/api/tron/tx/${form.txid.trim()}`);
  if (data.code !== 0) throw new Error(data.message || "查询交易失败");
  pushLog("交易回执查询", data);
  return data;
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

async function queryDelivery() {
  if (!form.projectId.trim()) throw new Error("请先填写 projectId");
  const client = requestClient();
  const { data } = await client.get(`/api/projects/${form.projectId.trim()}/webhook/deliveries`, {
    headers: merchantHeaders(),
  });
  if (data.code !== 0) throw new Error(data.message || "查询 Webhook 记录失败");
  pushLog("Webhook 投递记录查询", data);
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
  const [tx, status] = await Promise.all([queryTx(), queryStatus()]);
  const txOk = tx?.data?.info?.receipt?.result === "SUCCESS";
  const orderOk = status?.data?.status === "confirmed";
  if (txOk && orderOk) {
    pushLog("自动轮询", { message: "交易与订单均已成功，自动停止轮询" });
    stopPolling();
  }
}

async function startPolling() {
  if (polling.value) return;
  if (!form.txid.trim() || !form.orderId.trim()) {
    throw new Error("请先确保已有 txid 和 orderId");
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
  pay,
  queryTx,
  queryStatus,
  queryDelivery,
  startPolling,
  stopPolling,
};

async function runAction(key) {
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
</script>

<template>
  <section class="space-y-4">
    <div class="grid gap-4 lg:grid-cols-2">
      <div class="card">
        <h2 class="card-title">基础配置</h2>
        <div class="grid gap-3">
          <label class="field"><span>API Base</span><input v-model="form.apiBase" /></label>
          <label class="field"><span>Merchant Wallet</span><input v-model="form.merchantWallet" /></label>
          <label class="field"><span>Merchant Chain</span><input v-model="form.merchantChain" /></label>
          <label class="field"><span>Project ID</span><input v-model="form.projectId" /></label>
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">订单与回调</h2>
        <div class="grid gap-3">
          <label class="field"><span>Webhook URL</span><input v-model="form.webhookUrl" /></label>
          <label class="field"><span>Webhook Secret</span><input v-model="form.webhookSecret" /></label>
          <label class="field"><span>Merchant Order No</span><input v-model="form.merchantOrderNo" /></label>
          <label class="field"><span>Amount(TRX)</span><input v-model="form.amount" type="number" step="0.000001" /></label>
        </div>
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">联调动作</h2>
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
      <div class="flex flex-wrap gap-2">
        <button
          v-for="item in quickActions"
          :key="item.key"
          class="action-btn"
          :disabled="loading || (item.key === 'startPolling' && polling) || (item.key === 'stopPolling' && !polling)"
          @click="runAction(item.key)"
        >
          {{ item.label }}
        </button>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-3">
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
        </div>
      </div>

      <div class="card">
        <h2 class="card-title">支付二维码</h2>
        <div class="qr-wrap">
          <img v-if="qrDataUrl" :src="qrDataUrl" alt="pay qrcode" class="h-56 w-56 rounded-lg ring-1 ring-slate-200" />
          <p v-else class="text-sm text-slate-500">创建订单后自动生成二维码</p>
        </div>
      </div>
    </div>

    <div class="card">
      <h2 class="card-title">响应日志</h2>
      <div class="space-y-2">
        <article v-for="(item, idx) in logs" :key="idx" class="log-item">
          <p class="mb-2 text-xs text-slate-500">{{ item.time }} · {{ item.title }}</p>
          <pre>{{ JSON.stringify(item.payload, null, 2) }}</pre>
        </article>
      </div>
    </div>
  </section>
</template>
