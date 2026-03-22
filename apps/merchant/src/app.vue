<script lang="ts" setup>
import { computed } from 'vue';

import { useAntdDesignTokens } from '@vben/hooks';
import { preferences, usePreferences } from '@vben/preferences';

import { App, ConfigProvider, theme } from 'ant-design-vue';

import { antdLocale } from '#/locales';
import SupportFloatWidget from './components/SupportFloatWidget.vue';

defineOptions({ name: 'App' });

const { isDark } = usePreferences();
const { tokens } = useAntdDesignTokens();
const envChain = String(import.meta.env.VITE_DEFAULT_CHAIN || 'tron').toLowerCase();
const envNetwork = String(import.meta.env.VITE_DEFAULT_NETWORK || 'nile').toLowerCase();
const envBadgeLabel = `${envChain.toUpperCase()} / ${envNetwork.toUpperCase()}`;
const envBadgeClass = computed(() =>
  /(mainnet|production|prod)$/i.test(envNetwork) ? 'is-mainnet' : 'is-testnet',
);

const tokenTheme = computed(() => {
  const algorithm = isDark.value
    ? [theme.darkAlgorithm]
    : [theme.defaultAlgorithm];

  // antd 紧凑模式算法
  if (preferences.app.compact) {
    algorithm.push(theme.compactAlgorithm);
  }

  return {
    algorithm,
    token: tokens,
  };
});
</script>

<template>
  <ConfigProvider :locale="antdLocale" :theme="tokenTheme">
    <App>
      <div class="env-badge" :class="envBadgeClass">
        {{ envBadgeLabel }}
      </div>
      <RouterView />
      <SupportFloatWidget />
    </App>
  </ConfigProvider>
</template>

<style scoped>
.env-badge {
  position: fixed;
  left: 18px;
  bottom: 18px;
  z-index: 9999;
  border-radius: 999px;
  padding: 6px 12px;
  font-size: 11px;
  font-weight: 700;
  letter-spacing: 0.14em;
  backdrop-filter: blur(12px);
  box-shadow: 0 12px 30px rgba(15, 23, 42, 0.16);
}

.env-badge.is-testnet {
  color: #0f7f5d;
  background: rgba(201, 255, 238, 0.9);
  border: 1px solid rgba(58, 181, 140, 0.28);
}

.env-badge.is-mainnet {
  color: #9a5a00;
  background: rgba(255, 242, 212, 0.92);
  border: 1px solid rgba(214, 147, 33, 0.28);
}
</style>
