<script setup>
import axios from "axios";
import QRCode from "qrcode";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { useToast } from "../composables/toast";
import { normalizeApiBase } from "../utils/api-base";

const route = useRoute();
const toast = useToast();
const loading = ref(false);
const creating = ref(false);
const linkInfo = ref(null);
const qrDataUrl = ref("");

const paymentLinkId = computed(() => String(route.params.paymentLinkId || ""));
const apiBase = computed(() =>
  normalizeApiBase(route.query.apiBase || import.meta.env.VITE_API_BASE_URL, "http://localhost:3000"),
);
const paymentChain = computed(() => String(linkInfo.value?.chain || "").trim().toLowerCase() || "tron");
const paymentNetwork = computed(() => String(linkInfo.value?.network || "").trim());
const paymentChainLabel = computed(() => `${paymentChain.value}${paymentNetwork.value ? ` / ${paymentNetwork.value}` : ""}`);
const checkoutUrl = computed(() => {
  const raw = String(linkInfo.value?.checkoutUrl || "");
  if (!raw) return window.location.href;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${window.location.origin}${raw}`;
});

async function loadLinkDetail() {
  loading.value = true;
  try {
    const { data } = await axios.get(`${apiBase.value}/api/public/payment-links/${paymentLinkId.value}`, { timeout: 10000 });
    if (data.code !== 0) throw new Error(data.message || "固定收款链接不存在");
    linkInfo.value = data.data;
    await updateQrCode();
  } catch (error) {
    toast.error(error.message);
  } finally {
    loading.value = false;
  }
}

async function updateQrCode() {
  qrDataUrl.value = await QRCode.toDataURL(checkoutUrl.value, { width: 320, margin: 1 });
}

async function startPay() {
  if (!paymentLinkId.value) return;
  creating.value = true;
  try {
    const { data } = await axios.post(`${apiBase.value}/api/public/payment-links/${paymentLinkId.value}/orders`, {});
    if (data.code !== 0) throw new Error(data.message || "创建支付订单失败");
    const paymentUrl = String(data?.data?.paymentUrl || "");
    if (!paymentUrl) throw new Error("未生成支付链接");
    const join = paymentUrl.includes("?") ? "&" : "?";
    const title = encodeURIComponent(String(linkInfo.value?.name || "固定收款"));
    window.location.href = `${paymentUrl}${join}apiBase=${encodeURIComponent(apiBase.value)}&flow=fixed&fixedLinkId=${encodeURIComponent(paymentLinkId.value)}&title=${title}&autoPay=1`;
  } catch (error) {
    toast.error(error.message);
  } finally {
    creating.value = false;
  }
}

onMounted(loadLinkDetail);
watch(checkoutUrl, () => {
  updateQrCode().catch(() => {});
});
</script>

<template>
  <section class="checkout-shell">
    <div class="checkout-panel">
      <header class="checkout-head">
        <div>
          <p class="checkout-brand">Flash Payment</p>
          <h1 class="checkout-title">安全支付收银台</h1>
          <p class="checkout-subtitle">固定收款场景：每次支付会自动创建新订单并进入统一支付流程。当前网络：{{ paymentChainLabel }}</p>
        </div>
      </header>

      <template v-if="loading">
        <div class="checkout-empty">正在加载收款信息...</div>
      </template>
      <template v-else-if="linkInfo">
        <div class="checkout-grid">
          <div class="checkout-order">
            <h2 class="order-title">{{ linkInfo.name || "固定收款" }}</h2>
            <div class="order-details">
              <div class="detail-item">
                <label>商品信息</label>
                <span>{{ linkInfo.name || "固定收款" }}</span>
              </div>
              <div class="detail-item">
                <label>收款码</label>
                <span>{{ linkInfo.paymentLinkId || "-" }}</span>
              </div>
              <div class="detail-item">
                <label>支付代币</label>
                <span>{{ linkInfo.token || "TRX" }}</span>
              </div>
              <div class="detail-item">
                <label>链网络</label>
                <span>{{ paymentChainLabel }}</span>
              </div>
              <div class="amount-item">
                <label>应付金额</label>
                <span>{{ linkInfo.amount }} {{ linkInfo.token || "TRX" }}</span>
              </div>
            </div>
            <div class="checkout-status">
              <p>请扫码支付，或点击下方按钮直接进入支付</p>
            </div>
          </div>

          <aside class="checkout-qr">
            <p class="qr-title">扫码进入支付</p>
            <div class="qr-box">
              <img v-if="qrDataUrl" :src="qrDataUrl" alt="payment qrcode" class="qr-image" />
            </div>
            <p class="qr-tips">该二维码可重复使用，每次会生成独立订单</p>
          </aside>
        </div>

        <div class="pay-button-area">
          <button class="pay-btn" :disabled="creating" @click="startPay">
            {{ creating ? "创建订单中..." : "立即支付" }}
          </button>
        </div>
      </template>
      <template v-else>
        <div class="checkout-empty">收款链接无效或已禁用</div>
      </template>
    </div>
  </section>
</template>
