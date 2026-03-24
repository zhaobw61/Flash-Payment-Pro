<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink, RouterView, useRoute, useRouter } from "vue-router";
import { useToast } from "./composables/toast";
import { useWalletStore } from "./stores/wallet";
import AppToast from "./components/AppToast.vue";
import HomePage from "./views/HomePage.vue";
import SupportFloatWidget from "./components/SupportFloatWidget.vue";

const route = useRoute();
const router = useRouter();
const walletStore = useWalletStore();
const toast = useToast();
const envNetwork = String(import.meta.env.VITE_DEFAULT_NETWORK || "nile").toLowerCase();
const envBadgeLabel = envNetwork === "mainnet" ? "MAINNET" : "NILE";
const hasScrolled = ref(false);
const mobileMenuOpen = ref(false);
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

function toggleMobileMenu() {
  mobileMenuOpen.value = !mobileMenuOpen.value;
}

async function connectWalletThenToast() {
  try {
    await walletStore.connectWallet();
    toast.success("钱包已连接");
    return true;
  } catch (error) {
    toast.error(error?.message || "连接钱包失败");
    return false;
  }
}

async function handleWalletAction() {
  if (walletStore.connected) {
    walletStore.disconnectWallet();
    mobileMenuOpen.value = false;
    toast.success("钱包已断开");
    return;
  }
  const connected = await connectWalletThenToast();
  if (connected) {
    mobileMenuOpen.value = false;
  }
}

async function handleHistoryAction() {
  if (!walletStore.connected) {
    const connected = await connectWalletThenToast();
    if (!connected) return;
  }
  mobileMenuOpen.value = false;
  await router.push("/payment-history");
}

const walletButtonLabel = computed(() => {
  if (walletStore.connected) return `${walletStore.shortAddress || "已连接"} 断开`;
  return "连接钱包";
});

const historyButtonLabel = computed(() => (walletStore.connected ? "支付历史" : "连接钱包后查看历史"));

onMounted(() => {
  walletStore.hydrate();
  walletStore.loadChainOptions().catch(() => {});
  walletStore.startAutoSync();
  onWindowScroll();
  window.addEventListener("scroll", onWindowScroll, { passive: true });
});

onBeforeUnmount(() => {
  walletStore.stopAutoSync();
  window.removeEventListener("scroll", onWindowScroll);
  if (typeof document !== "undefined") {
    document.body.style.overflow = "";
  }
});

watch(
  () => route.fullPath,
  () => {
    mobileMenuOpen.value = false;
  },
);

watch(mobileMenuOpen, (open) => {
  if (typeof document === "undefined") return;
  document.body.style.overflow = open ? "hidden" : "";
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
            <b class="env-badge-inline" :class="envNetwork === 'mainnet' ? 'is-mainnet' : 'is-nile'">
              {{ envBadgeLabel }}
            </b>
          </RouterLink>

          <nav class="app-nav app-nav-pro app-nav-desktop">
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

          <div class="app-header-right app-header-right-desktop">
            <span class="lang-pill">🌐 中文</span>
            <details class="chain-menu">
              <summary class="network-pill">
                <span class="network-dot">⛓</span>
                <span>{{ walletStore.currentChainLabel }}</span>
                <span class="caret">▾</span>
              </summary>
              <div class="dev-menu-panel chain-menu-panel">
                <button
                  v-for="item in walletStore.chains"
                  :key="item.key"
                  type="button"
                  class="dev-menu-item chain-menu-item"
                  :class="walletStore.selectedChainKey === item.key ? 'is-active' : ''"
                  @click="walletStore.setSelectedChain(item.key)"
                >
                  {{ item.label }}
                </button>
              </div>
            </details>
            <button type="button" class="control-pill" @click="handleHistoryAction">
              {{ historyButtonLabel }}
            </button>
            <button type="button" class="wallet-pill-big" :class="walletStore.connected ? 'is-connected' : ''" @click="handleWalletAction">
              {{ walletButtonLabel }}
            </button>
          </div>

          <button
            type="button"
            class="mobile-menu-trigger"
            :class="mobileMenuOpen ? 'is-open' : ''"
            @click="toggleMobileMenu"
          >
            <span />
            <span />
            <span />
          </button>
        </div>

        <div v-if="mobileMenuOpen" class="mobile-drawer-backdrop" @click="mobileMenuOpen = false">
          <aside class="mobile-drawer" @click.stop>
            <div class="mobile-drawer-head">
              <div>
                <p class="mobile-drawer-kicker">FLASH MENU</p>
                <strong>移动端导航</strong>
              </div>
              <button type="button" class="mobile-drawer-close" @click="mobileMenuOpen = false">×</button>
            </div>

            <div class="mobile-nav-panel">
              <nav class="mobile-nav-list">
                <RouterLink
                  v-for="item in navLinks"
                  :key="`mobile-${item.label}`"
                  class="mobile-nav-link"
                  :to="item.to"
                >
                  {{ item.label }}
                </RouterLink>
                <RouterLink
                  v-for="item in developerMenu"
                  :key="`mobile-doc-${item.label}`"
                  class="mobile-nav-link mobile-nav-link-soft"
                  :to="item.to"
                >
                  {{ item.label }}
                </RouterLink>
              </nav>

              <div class="mobile-nav-actions">
                <span class="lang-pill">🌐 中文</span>
                <details class="chain-menu">
                  <summary class="network-pill">
                    <span class="network-dot">⛓</span>
                    <span>{{ walletStore.currentChainLabel }}</span>
                    <span class="caret">▾</span>
                  </summary>
                  <div class="dev-menu-panel chain-menu-panel">
                    <button
                      v-for="item in walletStore.chains"
                      :key="`mobile-chain-${item.key}`"
                      type="button"
                      class="dev-menu-item chain-menu-item"
                      :class="walletStore.selectedChainKey === item.key ? 'is-active' : ''"
                      @click="walletStore.setSelectedChain(item.key)"
                    >
                      {{ item.label }}
                    </button>
                  </div>
                </details>
                <button type="button" class="control-pill" @click="handleHistoryAction">
                  {{ historyButtonLabel }}
                </button>
                <button
                  type="button"
                  class="wallet-pill-big"
                  :class="walletStore.connected ? 'is-connected' : ''"
                  @click="handleWalletAction"
                >
                  {{ walletButtonLabel }}
                </button>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </header>

    <main :class="isBuyerPage ? 'mx-auto max-w-3xl px-4 py-8 sm:px-6' : 'mx-auto max-w-6xl px-4 pb-8 pt-28 sm:px-6 sm:pt-32'">
      <RouterView v-slot="{ Component }">
        <component :is="Component || HomePage" />
      </RouterView>
    </main>

    <AppToast />
    <SupportFloatWidget />
  </div>
</template>

<style scoped>
.env-badge-inline {
  margin-left: 10px;
  display: inline-flex;
  align-items: center;
  border-radius: 999px;
  padding: 2px 8px;
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.12em;
}

.env-badge-inline.is-nile {
  color: #8ef7d0;
  background: rgba(15, 163, 120, 0.16);
  border: 1px solid rgba(84, 240, 187, 0.28);
}

.env-badge-inline.is-mainnet {
  color: #ffd78c;
  background: rgba(188, 117, 16, 0.18);
  border: 1px solid rgba(255, 193, 96, 0.3);
}
</style>
