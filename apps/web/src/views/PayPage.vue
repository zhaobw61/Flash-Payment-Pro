<script setup>
import axios from "axios";
import QRCode from "qrcode";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { SHARED_PAYMENT_ABI } from "../constants/sharedPaymentAbi";
import { useToast } from "../composables/toast";

const route = useRoute();
const toast = useToast();
const qrDataUrl = ref("");
const paying = ref(false);
const payTxid = ref("");
const polling = ref(false);
const autoPayTried = ref(false);
const redirectSeconds = ref(5);
const redirectStarted = ref(false);
const pollInfo = ref({
  serialUsed: false,
  txSuccess: false,
});
let pollTimer = null;
let redirectTimer = null;

const query = computed(() => route.query || {});
const apiBase = computed(() => String(route.query.apiBase || "http://localhost:3000").replace(/\/+$/, ""));
const paymentUrl = computed(() => window.location.href);
const paidDone = computed(() => pollInfo.value.serialUsed || pollInfo.value.txSuccess);
const autoPay = computed(() => String(query.value.autoPay || "") === "1");
const txSubmitted = computed(() => Boolean(String(payTxid.value || "").trim()));
const redirectTarget = computed(() => {
  const raw = String(query.value.redirect || "").trim();
  return raw || "/";
});

const tokenName = computed(() => {
  const token = String(query.value.token || "");
  if (!token || token === "TRX") return "TRX";
  return token;
});

const productTitle = computed(() => {
  const fromBrand = String(query.value.brand || "").trim();
  const fromTitle = String(query.value.title || "").trim();
  const fromSerial = String(query.value.serialNo || "").trim();
  return fromTitle || fromBrand || (fromSerial ? `订单 ${fromSerial}` : "商品支付");
});
const productOrderNo = computed(() => String(query.value.serialNo || "-"));

const amountDisplay = computed(() => {
  const amountRaw = String(query.value.amount || "0");
  const token = tokenName.value;
  const n = Number(amountRaw);
  if (!Number.isFinite(n)) return `${amountRaw} ${token}`;
  if (token === "TRX") return `${(n / 1e6).toString()} ${token}`;
  return `${amountRaw} ${token}`;
});

async function updateQrCode() {
  qrDataUrl.value = await QRCode.toDataURL(paymentUrl.value, {
    width: 320,
    margin: 1,
  });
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
  pollInfo.value = { serialUsed, txSuccess };
  if (serialUsed || txSuccess) stopPolling();
}

function stopPolling() {
  if (pollTimer) {
    clearInterval(pollTimer);
    pollTimer = null;
  }
  polling.value = false;
}

function stopRedirectCountdown() {
  if (redirectTimer) {
    clearInterval(redirectTimer);
    redirectTimer = null;
  }
}

function resolveRedirectUrl(raw) {
  if (/^https?:\/\//i.test(raw)) return raw;
  if (raw.startsWith("/")) return `${window.location.origin}${raw}`;
  return `${window.location.origin}/${raw}`;
}

function jumpToTarget() {
  window.location.href = resolveRedirectUrl(redirectTarget.value);
}

function startRedirectCountdown() {
  if (redirectStarted.value) return;
  redirectStarted.value = true;
  redirectSeconds.value = 5;
  stopRedirectCountdown();
  redirectTimer = setInterval(() => {
    redirectSeconds.value -= 1;
    if (redirectSeconds.value <= 0) {
      stopRedirectCountdown();
      jumpToTarget();
    }
  }, 1000);
}

async function startPolling() {
  if (polling.value) return;
  polling.value = true;
  try {
    await pollOnce();
  } catch (_error) {}
  if (!polling.value || paidDone.value) return;
  pollTimer = setInterval(async () => {
    try {
      await pollOnce();
    } catch (_error) {}
  }, 5000);
}

async function payNow() {
  if (paying.value) return;
  const tronLink = window.tronLink;
  const tronWeb = window.tronWeb;
  if (!tronLink || !tronWeb) {
    toast.error("未检测到 TronLink，请先安装并解锁钱包");
    return;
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
    const recipient = String(query.value.recipient || "");

    if (!contractAddress || !signature || !query.value.projectId || !query.value.serialNo || !recipient) {
      throw new Error("支付参数不完整");
    }
    if (!isTronAddress(tronWeb, contractAddress) || !isTronAddress(tronWeb, recipient)) {
      throw new Error("地址参数不合法");
    }

    const token = String(query.value.token || "").toUpperCase() || "410000000000000000000000000000000000000000";
    const contract = await tronWeb.contract(SHARED_PAYMENT_ABI, contractAddress);
    const requestArray = [
      String(query.value.projectId),
      recipient,
      token === "TRX" ? "410000000000000000000000000000000000000000" : token,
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
        txid = await contract.pay(requestArray, signature).send(sendOptions);
      } catch (_error) {
        txid = await contract.pay({
          projectId: String(query.value.projectId),
          recipient,
          token: token === "TRX" ? "410000000000000000000000000000000000000000" : token,
          amount: String(amount),
          serialNo: String(query.value.serialNo),
          deadline,
        }, signature).send(sendOptions);
      }
    } else {
      throw new Error("钱包未识别 pay 方法");
    }
    payTxid.value = txid;
    toast.success("交易已提交");
    startPolling();
  } catch (error) {
    toast.error(error?.message || "支付失败");
  } finally {
    paying.value = false;
  }
}

onMounted(updateQrCode);
watch(() => route.fullPath, updateQrCode);
onMounted(startPolling);
onMounted(async () => {
  if (autoPay.value && !autoPayTried.value && !paidDone.value) {
    autoPayTried.value = true;
    await payNow();
  }
});
watch(paidDone, (done) => {
  if (!done) return;
  stopPolling();
  startRedirectCountdown();
});
onMounted(() => {
  if (paidDone.value) startRedirectCountdown();
});
onBeforeUnmount(() => {
  stopPolling();
  stopRedirectCountdown();
});
</script>

<template>
  <section class="checkout-shell">
    <div class="checkout-panel">
      <header class="checkout-head">
        <div>
          <p class="checkout-brand">Flash Payment</p>
          <h1 class="checkout-title">安全支付收银台</h1>
        </div>
      </header>

      <div class="checkout-grid">
        <div class="checkout-order">
          <h2 class="order-title">{{ productTitle }}</h2>
          <div class="order-details">
            <div class="detail-item">
              <label>商品信息</label>
              <span>{{ productTitle }}</span>
            </div>
            <div class="detail-item">
              <label>订单编号</label>
              <span>{{ productOrderNo }}</span>
            </div>
            <div class="detail-item">
              <label>支付代币</label>
              <span>{{ tokenName }}</span>
            </div>
            <div class="amount-item">
              <label>应付金额</label>
              <span>{{ amountDisplay }}</span>
            </div>
          </div>

          <div v-if="paidDone" class="checkout-status success">
            <p>支付成功，页面即将自动跳转</p>
            <button class="action-btn checkout-btn" @click="jumpToTarget">
              {{ redirectSeconds }} 秒后自动跳转，点击立即前往
            </button>
          </div>
          <div v-else class="checkout-status">
            <p v-if="autoPay && paying">正在唤起钱包，请在钱包内完成支付确认</p>
            <p v-else-if="txSubmitted">交易已提交，等待链上确认</p>
            <p v-else>请扫码支付，或点击下方按钮唤起钱包</p>
          </div>
        </div>

        <aside class="checkout-qr">
          <p class="qr-title">扫码支付</p>
          <div class="qr-box">
            <img v-if="qrDataUrl" :src="qrDataUrl" alt="payment qrcode" class="qr-image" />
          </div>
          <p class="qr-tips">支持 TronLink 等钱包扫码支付</p>
        </aside>
      </div>

      <div class="pay-button-area" v-if="!paidDone && !txSubmitted && (!autoPay || !paying)">
        <button class="pay-btn" :disabled="paying" @click="payNow">
          {{ paying ? "支付中..." : "立即支付" }}
        </button>
      </div>
    </div>
  </section>
</template>
