<script lang="ts" setup>
import { Alert, Button, Card, Select, Typography } from 'ant-design-vue';
import { computed, onMounted, ref } from 'vue';

import { merchantApi } from '#/api';
import { useAuthStore } from '#/store';

const authStore = useAuthStore();
const lastChain = String(localStorage.getItem('flash_merchant_chain') || '').trim();
const defaultChain = String(
  lastChain ||
    import.meta.env.VITE_DEFAULT_CHAIN ||
    'tron',
).trim() || 'tron';
const walletAddress = computed(() => localStorage.getItem('flash_merchant_wallet') || '');
const selectedChain = ref(defaultChain);
const chainOptions = ref<Array<{ label: string; value: string }>>([]);

function normalizeChainFamily(chain: string) {
  const family = String(chain || '').trim().toLowerCase();
  if (['eth', 'ethereum', 'bsc', 'evm'].includes(family)) return 'evm';
  return 'tron';
}

const currentWalletHint = computed(() =>
  normalizeChainFamily(selectedChain.value) === 'evm'
    ? 'MetaMask / OKX Wallet / TokenPocket'
    : 'TronLink / TokenPocket',
);

const recentChainLabel = computed(() => {
  const match = chainOptions.value.find((item) => item.value === lastChain);
  return match?.label || lastChain.toUpperCase();
});

async function loadChainOptions() {
  try {
    const resp = await merchantApi.listChainNetworks({ includeInactive: false });
    const seen = new Set<string>();
    chainOptions.value = (resp?.items || [])
      .map((item: Record<string, any>) => ({
        family: normalizeChainFamily(String(item?.family || item?.chain || 'tron')),
        label: String(item?.label || item?.displayName || item?.name || item?.chain || '').trim(),
        value: String(item?.chain || '').trim(),
      }))
      .filter((item: { family: string; label: string; value: string }) => {
        if (!item.value || seen.has(item.value)) return false;
        seen.add(item.value);
        return true;
      })
      .map((item: { family: string; label: string; value: string }) => ({
        value: item.value,
        label:
          item.label ||
          (item.family === 'evm'
            ? `${item.value.toUpperCase()} / EVM`
            : item.value.toUpperCase()),
      }));
  } catch {
    chainOptions.value = [];
  }

  if (!chainOptions.value.some((item) => item.value === selectedChain.value)) {
    selectedChain.value = chainOptions.value[0]?.value || defaultChain;
  }
}

onMounted(loadChainOptions);

defineOptions({ name: 'Login' });
</script>

<template>
  <div class="merchant-login-page">
    <Card :bordered="false" class="merchant-login-card">
      <Typography.Title :level="2">Flash Payment 商户工作台</Typography.Title>
      <Typography.Paragraph type="secondary">
        连接商户钱包并完成签名校验后，即可进入收款与订单管理控制台。
      </Typography.Paragraph>

      <Select
        v-model:value="selectedChain"
        :options="chainOptions"
        placeholder="选择商户登录链"
        size="large"
        style="margin-bottom: 16px; width: 100%"
      />

      <Alert
        v-if="walletAddress"
        :message="`最近使用钱包：${walletAddress}`"
        :description="lastChain ? `最近登录链：${recentChainLabel}` : undefined"
        show-icon
        style="margin-bottom: 16px"
        type="info"
      />

      <Alert
        :message="`当前建议钱包：${currentWalletHint}`"
        show-icon
        style="margin-bottom: 16px"
        type="success"
      />

      <Button
        block
        size="large"
        type="primary"
        @click="authStore.authLogin({ chain: selectedChain })"
      >
        连接 {{ currentWalletHint }} 并登录
      </Button>
    </Card>
  </div>
</template>

<style scoped>
.merchant-login-page {
  min-height: 100%;
  display: grid;
  place-items: center;
  padding: 24px;
}

.merchant-login-card {
  width: min(520px, 100%);
  border-radius: 16px;
}
</style>
