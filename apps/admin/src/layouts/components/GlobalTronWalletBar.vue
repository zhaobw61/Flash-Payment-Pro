<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { message } from 'ant-design-vue';

import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';
import { connectTronWallet, hydrateTronWalletState, refreshOwnerStatus, tronWalletState } from '#/utils/tron-wallet';

const loading = ref(false);

const shortWallet = computed(() => {
  const value = String(tronWalletState.walletAddress || '').trim();
  if (!value) return '-';
  if (value.length <= 14) return value;
  return `${value.slice(0, 6)}...${value.slice(-6)}`;
});

const shortContract = computed(() => {
  const value = String(tronWalletState.contractAddress || '').trim();
  if (!value) return '-';
  if (value.length <= 18) return value;
  return `${value.slice(0, 8)}...${value.slice(-8)}`;
});

const ownerTagColor = computed(() => (tronWalletState.isOwner ? 'gold' : 'default'));
const walletTagColor = computed(() => (tronWalletState.connected ? 'green' : 'default'));

async function connect() {
  loading.value = true;
  try {
    const wallet = await connectTronWallet();
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    message.success(`已连接 TronLink：${wallet}`);
  } catch (error: any) {
    message.error(error?.message || '连接 TronLink 失败');
  } finally {
    loading.value = false;
  }
}

async function refreshOwner() {
  loading.value = true;
  try {
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    message.success('已刷新 owner 状态');
  } catch (error: any) {
    message.error(error?.message || '刷新 owner 状态失败');
  } finally {
    loading.value = false;
  }
}

onMounted(async () => {
  await hydrateTronWalletState();
});
</script>

<template>
  <div class="global-wallet-fab">
    <a-popover trigger="click" placement="bottomRight" overlay-class-name="wallet-popover-overlay">
      <template #content>
        <div class="wallet-popover">
          <div class="wallet-popover-head">
            <div class="wallet-popover-title">链上钱包</div>
            <a-tag :color="ownerTagColor">
              {{ tronWalletState.isOwner ? 'Owner' : '非 Owner' }}
            </a-tag>
          </div>

          <div class="wallet-popover-row">
            <span class="wallet-popover-label">合约</span>
            <span class="wallet-popover-value mono">{{ shortContract }}</span>
          </div>
          <div class="wallet-popover-row">
            <span class="wallet-popover-label">钱包</span>
            <span class="wallet-popover-value mono">{{ shortWallet }}</span>
          </div>

          <a-space style="margin-top: 10px">
            <a-button size="small" type="primary" :loading="loading" @click="connect">
              连接
            </a-button>
            <a-button size="small" :loading="loading" @click="refreshOwner">刷新权限</a-button>
          </a-space>
        </div>
      </template>

      <a-badge :status="tronWalletState.connected ? 'success' : 'default'" offset="[-2, 2]">
        <a-button type="primary" class="wallet-fab-btn">
          <span class="wallet-fab-dot" :class="{ on: tronWalletState.connected }" />
          链上钱包
          <a-tag :color="walletTagColor" class="wallet-fab-tag">
            {{ tronWalletState.connected ? '已连接' : '未连接' }}
          </a-tag>
        </a-button>
      </a-badge>
    </a-popover>
  </div>
</template>

