<script lang="ts" setup>
import { computed } from 'vue';

import { useAntdDesignTokens } from '@vben/hooks';
import { preferences, usePreferences } from '@vben/preferences';

import { App, ConfigProvider, theme } from 'ant-design-vue';

import { antdLocale } from '#/locales';

defineOptions({ name: 'App' });

const { isDark } = usePreferences();
const { tokens } = useAntdDesignTokens();
const envChain = String(import.meta.env.VITE_DEFAULT_CHAIN || 'tron').toUpperCase();
const envNetwork = String(import.meta.env.VITE_DEFAULT_NETWORK || 'test').toUpperCase();
const envBadgeLabel = `${envChain} / ${envNetwork}`;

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
      <div class="env-badge">
        {{ envBadgeLabel }}
      </div>
      <RouterView />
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

.env-badge {
  color: #0f3f73;
  background: rgba(225, 238, 255, 0.92);
  border: 1px solid rgba(86, 136, 255, 0.24);
}
</style>
