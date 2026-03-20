<script setup>
import { computed } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";
import AppToast from "./components/AppToast.vue";

const route = useRoute();
const isBuyerPage = computed(() => {
  const path = String(route.path || "");
  return path.startsWith("/pay") || path.startsWith("/fixed-pay/");
});
</script>

<template>
  <div class="min-h-screen bg-slate-50 text-slate-900">
    <header v-if="!isBuyerPage" class="mx-auto max-w-6xl px-4 pb-3 pt-6 sm:px-6">
      <div class="rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-200">
        <div class="flex flex-wrap items-center justify-between gap-3">
          <h1 class="text-2xl font-semibold">Flash Payment Web</h1>
          <nav class="flex flex-wrap gap-2">
            <RouterLink class="action-btn" to="/">首页</RouterLink>
            <RouterLink class="action-btn btn-soft" to="/payment-lab">支付联调台</RouterLink>
            <RouterLink class="action-btn" to="/contract-lab">合约验收台</RouterLink>
          </nav>
        </div>
      </div>
    </header>
    <main :class="isBuyerPage ? 'mx-auto max-w-3xl px-4 py-8 sm:px-6' : 'mx-auto max-w-6xl px-4 pb-8 sm:px-6'">
      <RouterView />
    </main>
    <AppToast />
  </div>
</template>
