<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { message } from 'ant-design-vue';

import { adminApi } from '#/api';
import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';
import {
  connectTronWallet,
  hydrateTronWalletState,
  refreshOwnerStatus as refreshTronOwnerStatus,
  toDisplayAddress,
  tronWalletState,
} from '#/utils/tron-wallet';

const loading = reactive({
  connect: false,
  refresh: false,
});

const scope = reactive({
  chain: '',
  network: '',
});

const chainNetworks = ref<any[]>([]);
const chainContracts = ref<any[]>([]);

const evmWalletState = reactive({
  walletAddress: '',
  ownerAddress: '',
  isOwner: false,
  connected: false,
  ready: false,
});

function normalizeChainFamily(chain: string) {
  const family = String(chain || '').trim().toLowerCase();
  if (['eth', 'ethereum', 'bsc', 'evm'].includes(family)) return 'evm';
  return 'tron';
}

function normalizeEvmAddress(address: string) {
  const raw = String(address || '').trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(raw)) return '';
  return raw.toLowerCase();
}

function sameEvmAddress(left: string, right: string) {
  const l = normalizeEvmAddress(left);
  const r = normalizeEvmAddress(right);
  return Boolean(l) && l === r;
}

function readInjectedEvmState() {
  const ethereum = (window as any)?.ethereum;
  return {
    ethereum,
    providerReady: Boolean(ethereum?.request),
    walletAddress: String(ethereum?.selectedAddress || '').trim(),
    chainIdHex: String(ethereum?.chainId || '').trim().toLowerCase(),
  };
}

const currentNetworkConfig = computed(
  () =>
    chainNetworks.value.find(
      (item) =>
        String(item?.chain || '').trim().toLowerCase() === String(scope.chain || '').trim().toLowerCase()
        && String(item?.network || '').trim().toLowerCase() === String(scope.network || '').trim().toLowerCase(),
    ) || null,
);

const currentFamily = computed(() =>
  normalizeChainFamily(String(currentNetworkConfig.value?.family || scope.chain || 'tron')),
);

const currentContract = computed(
  () =>
    chainContracts.value.find((item) => String(item?.contractType || '').trim() === 'shared_payment') || null,
);

const currentContractAddress = computed(() => String(currentContract.value?.address || '').trim());
const currentWalletState = computed(() => (currentFamily.value === 'evm' ? evmWalletState : tronWalletState));

const chainOptions = computed(() => {
  const seen = new Set<string>();
  return chainNetworks.value
    .map((item) => String(item?.chain || '').trim())
    .filter((item) => item && !seen.has(item) && seen.add(item))
    .map((item) => ({ label: item.toUpperCase(), value: item }));
});

const networkOptions = computed(() =>
  chainNetworks.value
    .filter((item) => String(item?.chain || '').trim().toLowerCase() === String(scope.chain || '').trim().toLowerCase())
    .map((item) => ({
      label: `${String(item?.network || '').trim()}${item?.isDefault ? '（默认）' : ''}`,
      value: String(item?.network || '').trim(),
    })),
);

const shortWallet = computed(() => {
  const value = String(currentWalletState.value.walletAddress || '').trim();
  if (!value) return '-';
  if (value.length <= 16) return value;
  return `${value.slice(0, 8)}...${value.slice(-6)}`;
});

const shortContract = computed(() => {
  const value = String(currentContractAddress.value || '').trim();
  if (!value) return '-';
  const display = currentFamily.value === 'tron' ? toDisplayAddress(value) : value;
  if (display.length <= 20) return display;
  return `${display.slice(0, 10)}...${display.slice(-8)}`;
});

const ownerTagColor = computed(() => (currentWalletState.value.isOwner ? 'gold' : 'default'));
const walletTagColor = computed(() => (currentWalletState.value.connected ? 'green' : 'default'));
const scopeLabel = computed(() => `${scope.chain || '-'} / ${scope.network || '-'}`);

async function loadChainOptions() {
  const resp = await adminApi.listChainNetworks({ includeInactive: false });
  chainNetworks.value = resp?.items || [];
  if (!scope.chain || !scope.network) {
    const defaultItem = chainNetworks.value.find((item) => item?.isDefault) || chainNetworks.value[0] || null;
    scope.chain = String(defaultItem?.chain || '').trim();
    scope.network = String(defaultItem?.network || '').trim();
  }
}

async function loadScopeResources() {
  if (!scope.chain || !scope.network) {
    chainContracts.value = [];
    return;
  }
  const contractsResp = await adminApi.listChainContracts({
    includeInactive: false,
    chain: scope.chain,
    network: scope.network,
  });
  chainContracts.value = contractsResp?.items || [];
}

function resetEvmWalletState() {
  evmWalletState.walletAddress = '';
  evmWalletState.ownerAddress = '';
  evmWalletState.isOwner = false;
  evmWalletState.connected = false;
  evmWalletState.ready = true;
}

async function hydrateEvmWalletState() {
  const { providerReady, walletAddress } = readInjectedEvmState();
  if (!providerReady) {
    resetEvmWalletState();
    return;
  }
  evmWalletState.walletAddress = walletAddress;
  evmWalletState.connected = Boolean(walletAddress);
  evmWalletState.ready = true;
}

async function getEvmContext(requireSigner = false) {
  const injected = readInjectedEvmState();
  if (!injected.providerReady) {
    throw new Error('未检测到 EVM 钱包，请先安装 MetaMask、OKX Wallet 或 TokenPocket');
  }
  const { ethereum } = injected;
  const { ethers } = await import('ethers');
  const expectedChainId = String(currentNetworkConfig.value?.chainId || '').trim();
  const chainIdHex = requireSigner
    ? String(injected.chainIdHex || (await ethereum.request({ method: 'eth_chainId' })) || '').trim().toLowerCase()
    : injected.chainIdHex;
  const expectedChainIdHex = expectedChainId ? `0x${BigInt(expectedChainId).toString(16)}` : '';
  if (expectedChainIdHex && chainIdHex && expectedChainIdHex.toLowerCase() !== chainIdHex) {
    throw new Error(`当前钱包网络不匹配，请切换到 ${scope.chain} / ${scope.network}`);
  }
  const provider = new ethers.BrowserProvider(ethereum, 'any');
  if (!requireSigner) {
    return { ethers, provider, walletAddress: injected.walletAddress };
  }
  await ethereum.request({ method: 'eth_requestAccounts' });
  const signer = await provider.getSigner();
  const walletAddress = String(await signer.getAddress() || '').trim();
  return { ethers, provider, signer, walletAddress };
}

async function refreshOwner() {
  if (!currentContractAddress.value) {
    message.warning('当前链路未配置 shared_payment 合约');
    return;
  }
  loading.refresh = true;
  try {
    if (currentFamily.value === 'evm') {
      const { ethers, provider, walletAddress } = await getEvmContext(false);
      const contract = new ethers.Contract(currentContractAddress.value, SHARED_PAYMENT_ABI as any, provider);
      const ownerMethod = (contract as any)?.owner;
      if (typeof ownerMethod !== 'function') throw new Error('shared_payment.owner 方法不存在');
      const ownerAddress = String(await ownerMethod.call(contract) || '').trim();
      evmWalletState.walletAddress = walletAddress;
      evmWalletState.ownerAddress = ownerAddress;
      evmWalletState.connected = Boolean(walletAddress);
      evmWalletState.ready = true;
      evmWalletState.isOwner = Boolean(walletAddress) && sameEvmAddress(walletAddress, ownerAddress);
    } else {
      tronWalletState.contractAddress = currentContractAddress.value;
      await refreshTronOwnerStatus(SHARED_PAYMENT_ABI as any, currentContractAddress.value);
    }
    message.success('已刷新权限状态');
  } catch (error: any) {
    message.error(error?.message || '刷新权限状态失败');
  } finally {
    loading.refresh = false;
  }
}

async function connect() {
  if (!currentContractAddress.value) {
    message.warning('当前链路未配置 shared_payment 合约');
    return;
  }
  loading.connect = true;
  try {
    if (currentFamily.value === 'evm') {
      const { walletAddress } = await getEvmContext(true);
      evmWalletState.walletAddress = walletAddress;
      evmWalletState.connected = Boolean(walletAddress);
      evmWalletState.ready = true;
      await refreshOwner();
      message.success(`已连接 EVM 钱包：${walletAddress}`);
      return;
    }
    tronWalletState.contractAddress = currentContractAddress.value;
    const wallet = await connectTronWallet();
    await refreshTronOwnerStatus(SHARED_PAYMENT_ABI as any, currentContractAddress.value);
    message.success(`已连接 TronLink：${wallet}`);
  } catch (error: any) {
    message.error(error?.message || '连接当前链钱包失败');
  } finally {
    loading.connect = false;
  }
}

watch(
  () => scope.chain,
  () => {
    if (!networkOptions.value.some((item) => item.value === scope.network)) {
      scope.network = networkOptions.value[0]?.value || '';
    }
  },
);

watch(
  () => [scope.chain, scope.network],
  async ([chain, network]) => {
    if (!chain || !network) return;
    await loadScopeResources();
    if (currentContractAddress.value) {
      await refreshOwner().catch(() => {});
    }
  },
);

onMounted(async () => {
  await hydrateTronWalletState();
  await hydrateEvmWalletState();
  await loadChainOptions();
  if (scope.chain && scope.network) {
    await loadScopeResources();
    if (currentContractAddress.value) {
      await refreshOwner().catch(() => {});
    }
  }
});
</script>

<template>
  <div class="global-wallet-fab">
    <a-popover trigger="click" placement="bottomRight" overlay-class-name="wallet-popover-overlay">
      <template #content>
        <div class="wallet-popover">
          <div class="wallet-popover-head">
            <div class="wallet-popover-title">多链钱包</div>
            <a-tag :color="ownerTagColor">
              {{ currentWalletState.isOwner ? 'Owner' : '非 Owner' }}
            </a-tag>
          </div>

          <div class="wallet-popover-row">
            <span class="wallet-popover-label">链路</span>
            <span class="wallet-popover-value">{{ scopeLabel }}</span>
          </div>
          <div class="wallet-popover-row">
            <span class="wallet-popover-label">链族</span>
            <span class="wallet-popover-value">{{ currentFamily.toUpperCase() }}</span>
          </div>
          <div class="wallet-popover-row">
            <span class="wallet-popover-label">合约</span>
            <span class="wallet-popover-value mono">{{ shortContract }}</span>
          </div>
          <div class="wallet-popover-row">
            <span class="wallet-popover-label">钱包</span>
            <span class="wallet-popover-value mono">{{ shortWallet }}</span>
          </div>

          <a-space direction="vertical" style="width: 100%; margin-top: 10px" :size="8">
            <a-select v-model:value="scope.chain" size="small" placeholder="选择链" :options="chainOptions" />
            <a-select v-model:value="scope.network" size="small" placeholder="选择网络" :options="networkOptions" />
            <a-space>
              <a-button size="small" type="primary" :loading="loading.connect" @click="connect">
                连接
              </a-button>
              <a-button size="small" :loading="loading.refresh" @click="refreshOwner">刷新权限</a-button>
            </a-space>
          </a-space>
        </div>
      </template>

      <a-badge :status="currentWalletState.connected ? 'success' : 'default'" offset="[-2, 2]">
        <a-button type="primary" class="wallet-fab-btn">
          <span class="wallet-fab-dot" :class="{ on: currentWalletState.connected }" />
          多链钱包
          <a-tag :color="walletTagColor" class="wallet-fab-tag">
            {{ currentWalletState.connected ? '已连接' : '未连接' }}
          </a-tag>
        </a-button>
      </a-badge>
    </a-popover>
  </div>
</template>
