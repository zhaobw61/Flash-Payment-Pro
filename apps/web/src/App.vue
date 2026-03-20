<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import { RouterLink, RouterView, useRoute } from "vue-router";
import AppToast from "./components/AppToast.vue";

const route = useRoute();
const hasScrolled = ref(false);
const isBuyerPage = computed(() => {
  const path = String(route.path || "");
  return path.startsWith("/pay") || path.startsWith("/fixed-pay/");
});

const navLinks = [
  { to: { path: "/", hash: "#overview" }, label: "FLASHPAY 是什么" },
  { to: { path: "/", hash: "#why" }, label: "为什么选择我们" },
  { to: { path: "/", hash: "#docs-menu" }, label: "商户得到什么" },
  { to: { path: "/", hash: "#about" }, label: "成为接入商户" },
];

const developerMenu = [
  { to: { path: "/docs-center", hash: "#quickstart" }, label: "快速开始" },
  { to: { path: "/docs-center", hash: "#order-integration" }, label: "按单支付接入" },
  { to: { path: "/docs-center", hash: "#fixed-integration" }, label: "固定收款接入" },
  { to: { path: "/docs-center", hash: "#webhook" }, label: "Webhook 接入" },
  { to: { path: "/docs-center", hash: "#faq" }, label: "常见问题" },
];

function onWindowScroll() {
  hasScrolled.value = window.scrollY > 8;
}

onMounted(() => {
  onWindowScroll();
  window.addEventListener("scroll", onWindowScroll, { passive: true });
});

onBeforeUnmount(() => {
  window.removeEventListener("scroll", onWindowScroll);
});
</script>

<template>
  <div class="app-shell min-h-screen text-slate-100">
    <header v-if="!isBuyerPage" class="app-header-wrap app-header-fixed">
      <div class="app-header-card" :class="hasScrolled ? 'is-scrolled' : ''">
        <div class="app-header-row">
          <RouterLink class="app-brand app-brand-pro" to="/">
            <span class="brand-check" />
            <span>FLASHPAY</span>
            <em>PRO</em>
          </RouterLink>

          <nav class="app-nav app-nav-pro">
            <RouterLink
              v-for="item in navLinks"
              :key="item.label"
              class="app-nav-link"
              :to="item.to"
            >
              {{ item.label }}
            </RouterLink>

            <details class="dev-menu">
              <summary class="app-nav-link">开发者文档</summary>
              <div class="dev-menu-panel">
                <RouterLink
                  v-for="item in developerMenu"
                  :key="item.label"
                  :to="item.to"
                  class="dev-menu-item"
                >
                  {{ item.label }}
                </RouterLink>
              </div>
            </details>
          </nav>

          <div class="app-header-right">
            <span class="lang-pill">🌐 中文</span>
            <button type="button" class="network-pill">
              <span class="network-dot">⛔</span>
              <span>TestNile</span>
              <span class="caret">▾</span>
            </button>
            <RouterLink class="control-pill" to="/docs-center#quickstart">控制台</RouterLink>
            <span class="wallet-pill-big">TKdQiH...eWdj</span>
          </div>
        </div>
      </div>
    </header>

    <main :class="isBuyerPage ? 'mx-auto max-w-3xl px-4 py-8 sm:px-6' : 'mx-auto max-w-6xl px-4 pb-8 pt-28 sm:px-6 sm:pt-32'">
      <RouterView />
    </main>

    <AppToast />
  </div>
</template>
