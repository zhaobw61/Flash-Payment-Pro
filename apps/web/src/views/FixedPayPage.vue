<script setup>
import axios from "axios";
import { computed, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";

const route = useRoute();
const router = useRouter();

const loading = ref(false);
const creating = ref(false);
const errorText = ref("");
const linkInfo = ref(null);
const copied = ref("");

const paymentLinkId = computed(() => String(route.params.paymentLinkId || ""));
const apiBase = computed(() => String(route.query.apiBase || "http://localhost:3000").replace(/\/+$/, ""));

async function loadLinkDetail() {
  loading.value = true;
  errorText.value = "";
  try {
    const { data } = await axios.get(`${apiBase.value}/api/public/payment-links/${paymentLinkId.value}`, { timeout: 10000 });
    if (data.code !== 0) throw new Error(data.message || "固定收款链接不存在");
    linkInfo.value = data.data;
  } catch (error) {
    errorText.value = error.message;
  } finally {
    loading.value = false;
  }
}

async function startPay() {
  if (!paymentLinkId.value) return;
  creating.value = true;
  errorText.value = "";
  try {
    const { data } = await axios.post(`${apiBase.value}/api/public/payment-links/${paymentLinkId.value}/orders`, {});
    if (data.code !== 0) throw new Error(data.message || "创建支付订单失败");
    const paymentUrl = String(data?.data?.paymentUrl || "");
    if (!paymentUrl) throw new Error("未生成支付链接");
    const join = paymentUrl.includes("?") ? "&" : "?";
    window.location.href = `${paymentUrl}${join}apiBase=${encodeURIComponent(apiBase.value)}`;
  } catch (error) {
    errorText.value = error.message;
  } finally {
    creating.value = false;
  }
}

async function copyValue(value, label) {
  try {
    await navigator.clipboard.writeText(String(value || ""));
    copied.value = `${label}已复制`;
    setTimeout(() => {
      copied.value = "";
    }, 1500);
  } catch (error) {
    errorText.value = `复制失败：${error.message}`;
  }
}

function backHome() {
  router.push("/");
}

onMounted(loadLinkDetail);
</script>

<template>
  <section class="mx-auto max-w-2xl space-y-4 pb-8">
    <div class="card">
      <div class="flex items-center justify-between gap-3">
        <h2 class="text-xl font-semibold text-slate-900">固定金额收款</h2>
        <button class="action-btn" @click="backHome">返回联调台</button>
      </div>
      <p class="mt-2 text-sm text-slate-500">这个收款码可重复使用，每次支付会自动创建一笔新订单。</p>
    </div>

    <div class="card">
      <p v-if="loading" class="text-sm text-slate-500">正在加载收款信息...</p>
      <template v-else-if="linkInfo">
        <div class="rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <p class="text-sm text-blue-700">{{ linkInfo.name || "固定收款" }}</p>
          <p class="mt-2 text-3xl font-semibold text-blue-900">{{ linkInfo.amount }} {{ linkInfo.token }}</p>
          <p class="mt-1 text-xs text-blue-700">收款地址：{{ linkInfo.recipient }}</p>
        </div>
        <div class="mt-4 flex flex-wrap gap-2">
          <button class="action-btn" :disabled="creating" @click="startPay">
            {{ creating ? "创建订单中..." : "立即支付" }}
          </button>
          <button class="action-btn" @click="copyValue(linkInfo.recipient, '收款地址')">复制收款地址</button>
        </div>
        <p class="mt-2 text-xs text-slate-500">点击“立即支付”后，会创建一笔新订单并跳转到支付页。</p>
        <p v-if="copied" class="mt-1 text-xs text-emerald-600">{{ copied }}</p>
      </template>
      <p v-else class="text-sm text-rose-600">收款链接无效或已禁用</p>
      <p v-if="errorText" class="mt-3 text-sm text-rose-600">{{ errorText }}</p>
      <button v-if="errorText" class="mt-3 action-btn" @click="loadLinkDetail">重试加载</button>
    </div>
  </section>
</template>
