<script setup>
import axios from "axios";
import { computed, onMounted, reactive, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { normalizeApiBase } from "../utils/api-base";

const route = useRoute();
const open = ref(false);
const loading = ref(false);
const isBuyerPage = computed(() => ["pay", "fixed-pay"].includes(String(route.name || "")));
const support = reactive({
  merchantEmail: "",
  merchantTelegram: "",
  platformEmail: "",
  platformTelegram: "",
});

const apiBase = computed(() =>
  normalizeApiBase(route.query.apiBase || import.meta.env.VITE_API_BASE_URL, "http://localhost:3000"),
);

async function loadSupport() {
  loading.value = true;
  try {
    support.merchantEmail = String(route.query.merchantSupportEmail || "");
    support.merchantTelegram = String(route.query.merchantSupportTelegram || "");
    support.platformEmail = String(route.query.platformSupportEmail || "");
    support.platformTelegram = String(route.query.platformSupportTelegram || "");

    if (!support.platformEmail && !support.platformTelegram) {
      const { data } = await axios.get(`${apiBase.value}/api/system/support`, { timeout: 8000 });
      support.platformEmail = String(data?.data?.supportEmail || data?.data?.email || "");
      support.platformTelegram = String(data?.data?.supportTelegram || data?.data?.telegram || "");
    }

    if (route.name === "fixed-pay" && !support.merchantEmail && !support.merchantTelegram) {
      const paymentLinkId = String(route.params.paymentLinkId || "");
      if (paymentLinkId) {
        const { data } = await axios.get(`${apiBase.value}/api/public/payment-links/${paymentLinkId}`, { timeout: 8000 });
        support.merchantEmail = String(data?.data?.merchantSupport?.email || "");
        support.merchantTelegram = String(data?.data?.merchantSupport?.telegram || "");
        support.platformEmail =
          support.platformEmail ||
          String(data?.data?.platformSupport?.supportEmail || data?.data?.platformSupport?.email || "");
        support.platformTelegram =
          support.platformTelegram ||
          String(data?.data?.platformSupport?.supportTelegram || data?.data?.platformSupport?.telegram || "");
      }
    }
  } catch (_error) {
  } finally {
    loading.value = false;
  }
}

const hasAnySupport = computed(
  () =>
    isBuyerPage.value
      || Boolean(
        support.merchantEmail || support.merchantTelegram || support.platformEmail || support.platformTelegram,
      ),
);

onMounted(loadSupport);
watch(() => route.fullPath, loadSupport);
</script>

<template>
  <div v-if="hasAnySupport" class="support-float">
    <button class="support-float-trigger" type="button" @click="open = !open">
      联系支持
    </button>

    <div v-if="open" class="support-float-panel">
      <div class="support-panel-head">
        <strong>联系支持</strong>
        <button type="button" @click="open = false">×</button>
      </div>
      <p v-if="loading" class="support-line">正在加载联系方式...</p>
      <template v-else>
        <div v-if="support.merchantEmail || support.merchantTelegram" class="support-block">
          <p class="support-block-title">商户联系方式</p>
          <p v-if="support.merchantEmail" class="support-line">邮箱：{{ support.merchantEmail }}</p>
          <p v-if="support.merchantTelegram" class="support-line">Telegram：{{ support.merchantTelegram }}</p>
        </div>
        <div v-if="support.platformEmail || support.platformTelegram" class="support-block">
          <p class="support-block-title">平台联系方式</p>
          <p v-if="support.platformEmail" class="support-line">邮箱：{{ support.platformEmail }}</p>
          <p v-if="support.platformTelegram" class="support-line">Telegram：{{ support.platformTelegram }}</p>
        </div>
        <p
          v-if="!support.merchantEmail && !support.merchantTelegram && !support.platformEmail && !support.platformTelegram"
          class="support-line"
        >
          暂未配置联系方式，请稍后重试或联系页面所属商户。
        </p>
      </template>
    </div>
  </div>
</template>
