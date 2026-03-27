<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';

import OrdersView from '#/views/merchant/OrdersView.vue';
import PaymentLinksView from '#/views/merchant/PaymentLinksView.vue';

const route = useRoute();
const router = useRouter();
const allowedTabs = new Set(['fixed', 'flexible', 'one-time']);

const activeTab = computed({
  get() {
    const raw = String(route.query.tab || '').trim().toLowerCase();
    return allowedTabs.has(raw) ? raw : 'fixed';
  },
  set(value: string) {
    const next = allowedTabs.has(value) ? value : 'fixed';
    router.replace({
      query: {
        ...route.query,
        tab: next,
      },
    });
  },
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <section class="page-hero page-hero--links">
        <h2 class="page-hero-title">收款中心</h2>
        <p class="page-hero-desc">固定费用、动态费用和一次性付款码统一收拢到一个入口管理。</p>
      </section>

      <a-card :bordered="false">
        <a-tabs v-model:activeKey="activeTab">
          <a-tab-pane key="fixed" tab="固定费用">
            <PaymentLinksView embedded mode-preset="fixed" />
          </a-tab-pane>
          <a-tab-pane key="flexible" tab="动态费用">
            <PaymentLinksView embedded mode-preset="flexible" />
          </a-tab-pane>
          <a-tab-pane key="one-time" tab="一次性付款码">
            <OrdersView embedded />
          </a-tab-pane>
        </a-tabs>
      </a-card>
    </a-space>
  </div>
</template>
