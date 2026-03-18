<script setup>
import axios from "axios";
import QRCode from "qrcode";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { SHARED_PAYMENT_ABI } from "../constants/sharedPaymentAbi";

const route = useRoute();
const router = useRouter();
const qrDataUrl = ref("");
const paying = ref(false);
const payTxid = ref("");
const polling = ref(false);
const pollError = ref("");
const pollInfo = ref({
  serialUsed: false,
  txSuccess: false,
  lastCheckAt: "",
});
const tokenOptions = ref([]);
let pollTimer = null;

const query = computed(() => route.query || {});

const chainName = computed(() => {
  const chainId = String(query.value.chainId || "");
  if (chainId === "3448148188") return "Tron Nile";
  return chainId ? `Chain ${chainId}` : "-";
});

const tokenName = computed(() => {
  const token = String(query.value.token || "");
  if (!token || token === "TRX") return "TRX";
  return token;
});

const currentTokenMeta = computed(() => {
  const tokenUpper = String(query.value.token || "").toUpperCase();
  if (!tokenUpper) return null;
  return tokenOptions.value.find((item) => String(item.code || "").toUpperCase() === tokenUpper) || null;
});

const amountRaw = computed(() => String(query.value.amount || "0"));

const amountDisplay = computed(() => {
  const amount = Number(amountRaw.value);
  if (!Number.isFinite(amount)) return amountRaw.value;
  const decimals = Number(currentTokenMeta.value?.decimals ?? (tokenName.value === "TRX" ? 6 : 0));
  if (!Number.isFinite(decimals) || decimals < 0) return amountRaw.value;
  const display = amount / 10 ** decimals;
  return `${display.toFixed(Math.min(decimals, 8)).replace(/\.?0+$/, "")} ${tokenName.value}`;
});

const deadlineText = computed(() => {
  const deadline = Number(query.value.deadline || 0);
  if (!Number.isFinite(deadline) || deadline <= 0) return "-";
  const ms = deadline * 1000;
  const date = new Date(ms);
  const expired = Date.now() > ms;
  return `${date.toLocaleString()}${expired ? "（已过期）" : ""}`;
});

const paymentUrl = computed(() => window.location.href);
const apiBase = computed(() => String(route.query.apiBase || "http://localhost:3000").replace(/\/+$/, ""));
const paidDone = computed(() => pollInfo.value.serialUsed || pollInfo.value.txSuccess);
const fixedLinkId = computed(() => String(query.value.fixedLinkId || ""));
const isFixedFlow = computed(() => String(query.value.flow || "").toLowerCase() === "fixed" || Boolean(fixedLinkId.value));
const nextFixedPayUrl = computed(() => {
  if (!fixedLinkId.value) return "";
  return `/fixed-pay/${fixedLinkId.value}?apiBase=${encodeURIComponent(apiBase.value)}`;
});

const summaryRows = computed(() => [
  { label: "项目 ID", value: query.value.projectId || "-" },
  { label: "订单号", value: query.value.serialNo || "-" },
  { label: "收款地址", value: query.value.recipient || "-" },
  { label: "合约地址", value: query.value.contractAddress || "-" },
  { label: "链路", value: chainName.value },
  { label: "Token", value: tokenName.value },
  { label: "Token 合约", value: currentTokenMeta.value?.contractAddress || (tokenName.value === "TRX" ? "TRX 原生币" : "-") },
  { label: "金额(最小单位)", value: amountRaw.value },
  { label: "支付截止", value: deadlineText.value },
]);

async function loadTokenOptions() {
  const { data } = await axios.get(`${apiBase.value}/api/system/tokens`, {
    params: { includeInactive: true },
    timeout: 10000,
  });
  tokenOptions.value = Array.isArray(data?.data?.items) ? data.data.items : [];
}

function isTronAddress(tronWeb, value) {
  if (!value) return false;
  if (typeof tronWeb?.isAddress === "function") return tronWeb.isAddress(value);
  if (typeof tronWeb?.address?.toHex === "function") {
    try {
      tronWeb.address.toHex(value);
      return true;
    } catch (_error) {
      return false;
    }
  }
  return false;
}

async function updateQrCode() {
  qrDataUrl.value = await QRCode.toDataURL(paymentUrl.value, {
    width: 300,
    margin: 1,
  });
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  polling.value = false;
}

async function checkSerialUsed() {
  const contractAddress = String(query.value.contractAddress || "");
  const serialNo = String(query.value.serialNo || "");
  if (!contractAddress || !serialNo) return false;
  const { data } = await axios.get(`${apiBase.value}/api/tron/contracts/shared/serial-used`, {
    params: { contractAddress, serialNo },
    timeout: 10000,
  });
  return Boolean(data?.data?.used);
}

async function checkTxSuccess() {
  const txid = String(payTxid.value || "");
  if (!txid) return false;
  const { data } = await axios.get(`${apiBase.value}/api/tron/tx/${txid}`, { timeout: 10000 });
  return data?.data?.info?.receipt?.result === "SUCCESS";
}

async function pollOnce() {
  const [serialUsed, txSuccess] = await Promise.all([checkSerialUsed(), checkTxSuccess()]);
  pollInfo.value = {
    serialUsed,
    txSuccess,
    lastCheckAt: new Date().toLocaleTimeString(),
  };
  pollError.value = "";
  if (serialUsed || txSuccess) {
    stopPolling();
  }
}

async function startPolling() {
  if (polling.value) return;
  polling.value = true;
  try {
    await pollOnce();
  } catch (error) {
    pollError.value = error.message;
  }
  if (!polling.value || paidDone.value) return;
  pollTimer = setInterval(async () => {
    try {
      await pollOnce();
    } catch (error) {
      pollError.value = error.message;
    }
  }, 5000);
}

async function payNow() {
  const tronLink = window.tronLink;
  const tronWeb = window.tronWeb;
  if (!tronLink || !tronWeb) {
    throw new Error("未检测到 TronLink，请先安装并解锁钱包");
  }

  paying.value = true;
  try {
    if (typeof tronLink.request === "function") {
      await tronLink.request({ method: "tron_requestAccounts" });
    }

    const contractAddress = String(query.value.contractAddress || "");
    const signature = String(query.value.signature || "");
    const amount = Number(query.value.amount || 0);
    const deadline = Number(query.value.deadline || 0);

    if (!contractAddress || !signature || !query.value.projectId || !query.value.serialNo || !query.value.recipient) {
      throw new Error("支付参数不完整，请回到联调台重新生成支付链接");
    }

    if (!isTronAddress(tronWeb, contractAddress)) {
      throw new Error("合约地址不合法");
    }

    if (!isTronAddress(tronWeb, String(query.value.recipient))) {
      throw new Error("收款地址不合法");
    }

    let token = String(query.value.token || "").toUpperCase();
    if (!token || token === "TRX") {
      token = currentTokenMeta.value?.contractAddress || "410000000000000000000000000000000000000000";
    } else {
      const matched = tokenOptions.value.find((item) => String(item.code || "").toUpperCase() === token);
      token = String(matched?.contractAddress || token);
    }

    if (token.startsWith("0x") && token.length === 42) {
      if (!tronWeb.address?.fromHex) throw new Error("当前钱包 tronWeb 不支持地址格式转换");
      token = tronWeb.address.fromHex(token);
    }

    const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, contractAddress);
    const request = {
      projectId: String(query.value.projectId),
      recipient: String(query.value.recipient),
      token,
      amount: String(amount),
      serialNo: String(query.value.serialNo),
      deadline,
    };
    const requestArray = [
      String(query.value.projectId),
      String(query.value.recipient),
      token,
      String(amount),
      String(query.value.serialNo),
      deadline,
    ];

    const sendOptions = {
      callValue: amount,
      feeLimit: 100_000_000,
      shouldPollResponse: false,
    };

    let txid = "";
    if (typeof contract.pay === "function") {
      try {
        txid = await contract.pay(request, signature).send(sendOptions);
      } catch (error) {
        txid = await contract.pay(requestArray, signature).send(sendOptions);
      }
    } else {
      const payBySignature = contract["pay((string,address,address,uint256,string,uint256),bytes)"];
      if (typeof payBySignature !== "function") {
        throw new Error("钱包未识别合约 pay 方法，请确认 TronLink 网络与合约地址");
      }
      txid = await payBySignature(requestArray, signature).send(sendOptions);
    }

    payTxid.value = txid;
    startPolling();
    alert(`支付交易已发起，txid: ${txid}`);
  } finally {
    paying.value = false;
  }
}

async function copyText(value, label) {
  try {
    await navigator.clipboard.writeText(value);
    alert(`${label}已复制`);
  } catch (error) {
    alert(`复制失败：${error.message}`);
  }
}

function backToLab() {
  router.push("/");
}

function continueFixedPay() {
  if (!nextFixedPayUrl.value) return;
  window.location.href = nextFixedPayUrl.value;
}

onMounted(updateQrCode);
onMounted(() => {
  loadTokenOptions().catch(() => {
    tokenOptions.value = [];
  });
});
watch(() => route.fullPath, updateQrCode);
watch(paidDone, (done) => {
  if (done) stopPolling();
});

onMounted(() => {
  if (route.query.txid) {
    payTxid.value = String(route.query.txid);
  }
  startPolling();
});

onBeforeUnmount(() => {
  stopPolling();
});
</script>

<template>
  <section class="mx-auto max-w-4xl space-y-4 pb-8">
    <div class="card">
      <div class="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 class="text-xl font-semibold text-slate-900">收银台</h2>
          <p v-if="paidDone" class="mt-1 text-sm text-emerald-600">该订单已完成支付，无需重复支付。</p>
          <p v-else class="mt-1 text-sm text-slate-500">请确认订单信息后，用钱包扫码或点击立即支付。</p>
        </div>
        <button class="action-btn" @click="backToLab">返回联调台</button>
      </div>
    </div>

    <div class="grid gap-4 lg:grid-cols-3">
      <div class="card lg:col-span-2">
        <h3 class="card-title">支付信息</h3>
        <div class="rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <p class="text-sm text-blue-700">应付金额</p>
          <p class="mt-2 text-3xl font-semibold text-blue-900">{{ amountDisplay }}</p>
          <p class="mt-1 text-xs text-blue-700">链：{{ chainName }} · Token：{{ tokenName }}</p>
          <div v-if="currentTokenMeta?.icon" class="mt-2 flex items-center gap-2 text-xs text-blue-700">
            <img :src="currentTokenMeta.icon" :alt="tokenName" class="h-4 w-4 rounded-full" />
            <span>精度：{{ currentTokenMeta.decimals }} · {{ currentTokenMeta.name }}</span>
          </div>
        </div>

        <div class="mt-4 grid gap-3 md:grid-cols-2">
          <article v-for="item in summaryRows" :key="item.label" class="rounded-xl border border-slate-200 bg-white p-3">
            <p class="text-xs text-slate-500">{{ item.label }}</p>
            <p class="mt-1 break-all text-sm text-slate-800">{{ item.value }}</p>
          </article>
        </div>
      </div>

      <div class="card">
        <h3 class="card-title">支付二维码</h3>
        <div class="qr-wrap">
          <img v-if="qrDataUrl" :src="qrDataUrl" alt="payment qrcode" class="h-64 w-64 rounded-xl ring-1 ring-slate-200" />
          <p v-else class="text-sm text-slate-500">二维码生成中...</p>
        </div>
        <p class="mt-3 text-xs text-slate-500">二维码内容是当前支付链接，可跨设备扫码打开。</p>
      </div>
    </div>

    <div class="card">
      <h3 class="card-title">快捷操作</h3>
      <div class="flex flex-wrap gap-2">
        <button v-if="!paidDone" class="action-btn" :disabled="paying" @click="payNow">{{ paying ? "支付中..." : "立即支付" }}</button>
        <button v-if="paidDone && isFixedFlow" class="action-btn" @click="continueFixedPay">继续支付下一笔</button>
        <button class="action-btn" @click="copyText(paymentUrl, '支付链接')">复制支付链接</button>
        <button class="action-btn" @click="copyText(String(query.signature || ''), '签名')">复制签名</button>
        <button class="action-btn" @click="copyText(String(query.serialNo || ''), '订单号')">复制订单号</button>
      </div>
      <p v-if="payTxid" class="mt-3 break-all text-sm text-emerald-700">支付已提交，TxID：{{ payTxid }}</p>
      <p v-if="paidDone && isFixedFlow" class="mt-1 text-xs text-emerald-600">固定收款模式：当前订单已完成，可直接创建下一笔支付。</p>
      <p class="mt-2 text-xs text-slate-500">
        轮询状态：{{ polling ? "轮询中" : "已停止" }} · serialUsed={{ pollInfo.serialUsed }} · txSuccess={{ pollInfo.txSuccess }}
        <span v-if="pollInfo.lastCheckAt"> · 最近检查：{{ pollInfo.lastCheckAt }}</span>
      </p>
      <p v-if="pollError" class="mt-1 text-xs text-rose-600">轮询异常：{{ pollError }}</p>
    </div>
  </section>
</template>
