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
const selectedProjectId = ref("");
const selectedToken = ref("");
const customAmount = ref("");

const paymentLinkId = computed(() => String(route.params.paymentLinkId || ""));
const apiBase = computed(() =>
  normalizeApiBase(route.query.apiBase || import.meta.env.VITE_API_BASE_URL, "http://localhost:3000"),
);
const mode = computed(() => String(linkInfo.value?.mode || "fixed").trim().toLowerCase());
const isFlexible = computed(() => mode.value === "flexible");

const projectOptions = computed(() => {
  const items = linkInfo.value?.projectOptions;
  return Array.isArray(items) ? items : [];
});

const activeProject = computed(() => {
  if (!isFlexible.value) return null;
  const exact = projectOptions.value.find((item) => item.projectId === selectedProjectId.value);
  return exact || projectOptions.value[0] || null;
});

const tokenOptions = computed(() => {
  const items = activeProject.value?.tokenOptions;
  return Array.isArray(items) ? items : [];
});

const activeToken = computed(() => {
  if (!isFlexible.value) return null;
  const exact = tokenOptions.value.find((item) => String(item.code || "") === String(selectedToken.value || ""));
  return exact || tokenOptions.value[0] || null;
});

const fixedToken = computed(() => String(linkInfo.value?.token || "TRX"));
const paymentChain = computed(() => {
  if (isFlexible.value) return String(activeProject.value?.chain || "").trim().toLowerCase() || "tron";
  return String(linkInfo.value?.chain || "").trim().toLowerCase() || "tron";
});
const paymentNetwork = computed(() => {
  if (isFlexible.value) return String(activeProject.value?.network || "").trim();
  return String(linkInfo.value?.network || "").trim();
});
const paymentChainLabel = computed(() => `${paymentChain.value}${paymentNetwork.value ? ` / ${paymentNetwork.value}` : ""}`);
const checkoutUrl = computed(() => {
  const raw = String(linkInfo.value?.checkoutUrl || "");
  if (!raw) return window.location.href;
  if (/^https?:\/\//i.test(raw)) return raw;
  return `${window.location.origin}${raw}`;
});

const amountDisplay = computed(() => {
  if (isFlexible.value) {
    const amount = String(customAmount.value || "").trim();
    const tokenCode = String(activeToken.value?.code || "").trim() || "-";
    if (!amount) return `待输入 ${tokenCode}`;
    return `${amount} ${tokenCode}`;
  }
  return `${String(linkInfo.value?.amount || "-")} ${fixedToken.value}`;
});

function initFlexibleState() {
  if (!isFlexible.value) return;
  selectedProjectId.value = String(linkInfo.value?.projectId || projectOptions.value[0]?.projectId || "");
  const currentProject = projectOptions.value.find((item) => item.projectId === selectedProjectId.value) || projectOptions.value[0];
  const currentTokens = Array.isArray(currentProject?.tokenOptions) ? currentProject.tokenOptions : [];
  const nativeToken = currentTokens.find((item) => item?.isNative);
  selectedToken.value = String(nativeToken?.code || currentTokens[0]?.code || "");
  customAmount.value = "";
}

function normalizeAmountInput(value) {
  const raw = String(value ?? "").trim();
  if (!raw) return "";
  const normalized = raw.replace(/,/g, "").replace(/-/g, "");
  const num = Number(normalized);
  if (!Number.isFinite(num) || num < 0) return "";
  return normalized;
}

function onAmountInput(event) {
  customAmount.value = normalizeAmountInput(event?.target?.value);
}

function onAmountKeydown(event) {
  if (event.key === "-" || event.key === "Minus") {
    event.preventDefault();
  }
}

async function loadLinkDetail() {
  loading.value = true;
  try {
    const { data } = await axios.get(`${apiBase.value}/api/public/payment-links/${paymentLinkId.value}`, { timeout: 10000 });
    if (data.code !== 0) throw new Error(data.message || "收款链接不存在");
    linkInfo.value = data.data;
    initFlexibleState();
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
    const payload = {};
    if (isFlexible.value) {
      const project = activeProject.value;
      const token = activeToken.value;
      const amount = normalizeAmountInput(customAmount.value);
      customAmount.value = amount;
      if (!project?.projectId) throw new Error("请选择可用链路");
      if (!token?.code) throw new Error("请选择币种");
      if (!amount || Number(amount) <= 0) throw new Error("请输入大于 0 的金额");
      payload.projectId = project.projectId;
      payload.chain = project.chain;
      payload.network = project.network;
      payload.token = token.code;
      payload.tokenAddress = token.contractAddress || undefined;
      payload.amount = amount;
    }

    const { data } = await axios.post(`${apiBase.value}/api/public/payment-links/${paymentLinkId.value}/orders`, payload);
    if (data.code !== 0) throw new Error(data.message || "创建支付订单失败");
    const paymentUrl = String(data?.data?.paymentUrl || "");
    if (!paymentUrl) throw new Error("未生成支付链接");
    const join = paymentUrl.includes("?") ? "&" : "?";
    const title = encodeURIComponent(String(linkInfo.value?.name || "收款链接"));
    const flow = encodeURIComponent(String(data?.data?.mode || mode.value || "fixed"));
    window.location.href = `${paymentUrl}${join}apiBase=${encodeURIComponent(apiBase.value)}&flow=${flow}&fixedLinkId=${encodeURIComponent(paymentLinkId.value)}&title=${title}&autoPay=1`;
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

watch(
  () => selectedProjectId.value,
  () => {
    if (!isFlexible.value) return;
    const exists = tokenOptions.value.some((item) => String(item.code || "") === String(selectedToken.value || ""));
    if (!exists) {
      selectedToken.value = String(tokenOptions.value[0]?.code || "");
    }
  },
);
</script>

<template>
  <section class="checkout-shell">
    <div class="checkout-panel fixed-checkout-panel">
      <header class="checkout-head">
        <div>
          <p class="checkout-brand">Flash Payment</p>
          <h1 class="checkout-title">安全支付收银台</h1>
          <p class="checkout-subtitle">
            <template v-if="isFlexible">
              灵活支付场景：买家可选择链路、币种和金额。当前链路：{{ paymentChainLabel }}
            </template>
            <template v-else>
              固定收款场景：每次支付会自动创建新订单并进入统一支付流程。当前网络：{{ paymentChainLabel }}
            </template>
          </p>
        </div>
      </header>

      <template v-if="loading">
        <div class="checkout-empty">正在加载收款信息...</div>
      </template>
      <template v-else-if="linkInfo">
        <div class="checkout-grid fixed-checkout-grid">
          <div class="checkout-order">
            <h2 class="order-title">{{ linkInfo.name || "收款链接" }}</h2>
            <div class="order-details">
              <div class="detail-item">
                <label>收款名称</label>
                <span>{{ linkInfo.name || "收款链接" }}</span>
              </div>
              <div class="detail-item">
                <label>收款码</label>
                <span>{{ linkInfo.paymentLinkId || "-" }}</span>
              </div>
              <div class="detail-item">
                <label>支付模式</label>
                <span>{{ isFlexible ? "灵活金额/链币" : "固定金额" }}</span>
              </div>
              <div v-if="isFlexible" class="detail-item">
                <label>选择链路</label>
                <select
                  v-model="selectedProjectId"
                  class="field-control"
                >
                  <option v-for="item in projectOptions" :key="item.projectId" :value="item.projectId">
                    {{ item.chain }}/{{ item.network }}
                  </option>
                </select>
              </div>
              <div v-else class="detail-item">
                <label>链网络</label>
                <span>{{ paymentChainLabel }}</span>
              </div>
              <div v-if="isFlexible" class="detail-item">
                <label>选择币种</label>
                <select
                  v-model="selectedToken"
                  class="field-control"
                >
                  <option v-for="item in tokenOptions" :key="`${item.code}-${item.contractAddress || ''}`" :value="item.code">
                    {{ item.code }}{{ item.isNative ? " (原生)" : "" }}
                  </option>
                </select>
              </div>
              <div v-else class="detail-item">
                <label>支付代币</label>
                <span>{{ fixedToken }}</span>
              </div>
              <div v-if="isFlexible" class="detail-item">
                <label>支付金额</label>
                <input
                  v-model="customAmount"
                  type="number"
                  min="0"
                  step="0.000001"
                  class="field-control"
                  placeholder="请输入金额"
                  @input="onAmountInput"
                  @keydown="onAmountKeydown"
                />
              </div>
              <div class="amount-item">
                <label>应付金额</label>
                <span>{{ amountDisplay }}</span>
              </div>
            </div>
            <div class="checkout-status">
              <p>请扫码进入当前收款页，或点击下方按钮直接创建订单并支付</p>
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

<style scoped>
.fixed-checkout-panel {
  border: 1px solid rgba(67, 136, 255, 0.24);
  background:
    radial-gradient(circle at 15% 0%, rgba(38, 240, 194, 0.1), transparent 45%),
    linear-gradient(180deg, rgba(2, 16, 46, 0.96), rgba(3, 14, 38, 0.96));
}

.fixed-checkout-grid {
  grid-template-columns: minmax(0, 1.12fr) minmax(320px, 0.88fr);
  align-items: stretch;
  gap: 32px;
}

.fixed-checkout-panel .order-details {
  border: 1px solid rgba(76, 126, 255, 0.22);
  border-radius: 22px;
  background: linear-gradient(180deg, rgba(7, 24, 61, 0.85), rgba(4, 17, 44, 0.82));
  padding: 8px 20px 2px;
}

.fixed-checkout-panel .detail-item {
  display: grid;
  grid-template-columns: 92px minmax(0, 1fr);
  align-items: center;
  gap: 14px;
  padding: 14px 0;
}

.fixed-checkout-panel .detail-item label {
  margin: 0;
}

.field-control {
  width: 100%;
  border: 1px solid rgba(121, 166, 255, 0.26);
  border-radius: 14px;
  background: rgba(4, 20, 49, 0.9);
  color: #e8f3ff;
  font-size: 16px;
  line-height: 1.25;
  padding: 11px 14px;
  appearance: none;
  outline: none;
  transition: border-color 0.18s ease, box-shadow 0.18s ease, background-color 0.18s ease;
}

.field-control::placeholder {
  color: rgba(194, 216, 255, 0.58);
}

.field-control:focus {
  border-color: rgba(31, 231, 180, 0.92);
  box-shadow: 0 0 0 3px rgba(31, 231, 180, 0.18);
  background: rgba(6, 24, 58, 0.95);
}

.field-control option {
  color: #e8f3ff;
  background: #031228;
}

.fixed-checkout-panel .checkout-qr {
  border: 1px solid rgba(76, 126, 255, 0.22);
  background: linear-gradient(180deg, rgba(10, 27, 66, 0.68), rgba(5, 20, 49, 0.76));
}

@media (max-width: 1160px) {
  .fixed-checkout-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 24px;
  }

  .fixed-checkout-panel .checkout-qr {
    max-width: 520px;
    width: 100%;
    margin: 0 auto;
  }
}

@media (max-width: 720px) {
  .fixed-checkout-panel .checkout-head {
    padding-bottom: 20px;
  }

  .fixed-checkout-panel .order-details {
    padding: 8px 14px 2px;
    border-radius: 16px;
  }

  .fixed-checkout-panel .detail-item {
    grid-template-columns: 1fr;
    gap: 8px;
    padding: 12px 0;
  }

  .fixed-checkout-panel .pay-btn {
    min-height: 50px;
    font-size: 30px;
    letter-spacing: 0.06em;
  }
}
</style>
