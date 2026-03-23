<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { Button, Space, Tag, message } from 'ant-design-vue';

import { adminApi } from '#/api';
import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';
import {
  connectTronWallet,
  ensureAddress as ensureTronAddress,
  getSharedContract,
  hydrateTronWalletState,
  refreshOwnerStatus as refreshTronOwnerStatus,
  tronWalletState,
} from '#/utils/tron-wallet';
import FormActionModal from './components/FormActionModal.vue';
import QueryTableSection from './components/QueryTableSection.vue';
import AddressToggleValue from './components/AddressToggleValue.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const projectLimitModalOpen = ref(false);
const feeModalOpen = ref(false);
const merchantDetailOpen = ref(false);
const merchantDetailLoading = ref(false);
const tierSaving = ref(false);
const resetRateLoading = ref(false);
const projectLimitFormRef = ref();

const chainNetworks = ref<any[]>([]);
const feeChainContracts = ref<any[]>([]);

const editingProjectLimit = reactive({ merchantId: '', projectLimit: 2 });
const feeEditing = reactive({
  merchantId: '',
  merchantWalletAddress: '',
  merchantPaymentFeeRate: 15,
  merchantWithdrawFeeRate: 15,
  paymentEnabled: false,
  paymentConfigured: '-',
  paymentEffective: '-',
  withdrawEnabled: false,
  withdrawConfigured: '-',
  withdrawEffective: '-',
});
const merchantDetail = reactive<any>({
  merchantId: '',
  walletAddress: '',
  tier: 'normal',
  status: '',
  projectLimit: 2,
  projectCreateRateWindowStartedAt: 0,
  projectCreateRateCount: 0,
  stats: {
    projectTotal: 0,
    activeProjectTotal: 0,
    orderTotal: 0,
    paymentTotal: 0,
    withdrawalTotal: 0,
  },
});

const feeScope = reactive({
  chain: '',
  network: '',
});

const evmWalletState = reactive({
  walletAddress: '',
  ownerAddress: '',
  isOwner: false,
  connected: false,
  ready: false,
});

const feeLoading = reactive({
  connect: false,
  read: false,
  write: false,
});

const query = reactive({
  keyword: '',
  status: '',
  page: 1,
  pageSize: 20,
});

function normalizeChainFamily(chain: string) {
  const family = String(chain || '').trim().toLowerCase();
  if (['eth', 'ethereum', 'bsc', 'evm'].includes(family)) return 'evm';
  return 'tron';
}

function toPlainText(value: any) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object' && typeof value.toString === 'function') return value.toString();
  return String(value);
}

function resetFeeRateView() {
  feeEditing.paymentEnabled = false;
  feeEditing.paymentConfigured = '-';
  feeEditing.paymentEffective = '-';
  feeEditing.withdrawEnabled = false;
  feeEditing.withdrawConfigured = '-';
  feeEditing.withdrawEffective = '-';
}

function extractTupleValue(tuple: any, key: string, index: number) {
  if (tuple?.[key] !== undefined) return toPlainText(tuple[key]);
  return toPlainText(tuple?.[index]);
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

function ensureEvmAddress(address: string, fieldName: string) {
  const raw = String(address || '').trim();
  if (!raw) throw new Error(`${fieldName} 不能为空`);
  if (!/^0x[0-9a-fA-F]{40}$/.test(raw)) throw new Error(`${fieldName} 不是有效的 EVM 地址`);
  return raw;
}

function isEvmAddressLike(address: string) {
  return /^0x[0-9a-fA-F]{40}$/.test(String(address || '').trim());
}

function isTronAddressLike(address: string) {
  const raw = String(address || '').trim();
  return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(raw) || /^41[0-9a-fA-F]{40}$/.test(raw);
}

function resolvePreferredScope(record: any) {
  const merchantChain = String(record?.walletChain || '').trim().toLowerCase();
  const fallbackItem = chainNetworks.value.find((item) => item?.isDefault) || chainNetworks.value[0] || null;
  const preferredChain =
    chainNetworks.value.some((item) => String(item?.chain || '').trim().toLowerCase() === merchantChain)
      ? merchantChain
      : String(fallbackItem?.chain || feeScope.chain || '').trim().toLowerCase();
  const networks = chainNetworks.value.filter(
    (item) => String(item?.chain || '').trim().toLowerCase() === preferredChain,
  );
  const preferredNetwork = String(
    networks.find((item) => item?.isDefault)?.network || networks[0]?.network || fallbackItem?.network || '',
  ).trim();
  feeScope.chain = preferredChain;
  feeScope.network = preferredNetwork;
}

const currentNetworkConfig = computed(
  () =>
    chainNetworks.value.find(
      (item) =>
        String(item?.chain || '').trim().toLowerCase() === String(feeScope.chain || '').trim().toLowerCase()
        && String(item?.network || '').trim().toLowerCase() === String(feeScope.network || '').trim().toLowerCase(),
    ) || null,
);

const currentFamily = computed(() =>
  normalizeChainFamily(String(currentNetworkConfig.value?.family || feeScope.chain || 'tron')),
);

const currentContract = computed(
  () =>
    feeChainContracts.value.find((item) => String(item?.contractType || '').trim() === 'shared_payment') || null,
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
    .filter(
      (item) => String(item?.chain || '').trim().toLowerCase() === String(feeScope.chain || '').trim().toLowerCase(),
    )
    .map((item) => ({
      label: `${String(item?.network || '').trim()}${item?.isDefault ? '（默认）' : ''}`,
      value: String(item?.network || '').trim(),
    })),
);

const merchantAddressCompatible = computed(() => {
  const wallet = String(feeEditing.merchantWalletAddress || '').trim();
  if (!wallet) return false;
  return currentFamily.value === 'evm' ? isEvmAddressLike(wallet) : isTronAddressLike(wallet);
});

const ownerTagColor = computed(() => (currentWalletState.value.isOwner ? 'green' : 'orange'));
const scopeTagText = computed(() => `${feeScope.chain || '-'} / ${feeScope.network || '-'}`);

async function loadChainOptions() {
  const resp = await adminApi.listChainNetworks({ includeInactive: false });
  chainNetworks.value = resp?.items || [];
  if (!feeScope.chain || !feeScope.network) {
    const fallbackItem = chainNetworks.value.find((item) => item?.isDefault) || chainNetworks.value[0] || null;
    feeScope.chain = String(fallbackItem?.chain || '').trim();
    feeScope.network = String(fallbackItem?.network || '').trim();
  }
}

async function loadFeeScopeResources() {
  if (!feeScope.chain || !feeScope.network) {
    feeChainContracts.value = [];
    return;
  }
  const resp = await adminApi.listChainContracts({
    includeInactive: false,
    chain: feeScope.chain,
    network: feeScope.network,
  });
  feeChainContracts.value = resp?.items || [];
}

function resetEvmWalletState() {
  evmWalletState.walletAddress = '';
  evmWalletState.ownerAddress = '';
  evmWalletState.isOwner = false;
  evmWalletState.connected = false;
  evmWalletState.ready = true;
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
    throw new Error(`当前钱包网络不匹配，请切换到 ${feeScope.chain} / ${feeScope.network}`);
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

async function connectFeeWallet() {
  feeLoading.connect = true;
  try {
    if (!currentContractAddress.value) {
      throw new Error('当前链路未配置 shared_payment 合约');
    }
    if (currentFamily.value === 'evm') {
      const { walletAddress } = await getEvmContext(true);
      evmWalletState.walletAddress = walletAddress;
      evmWalletState.connected = Boolean(walletAddress);
      evmWalletState.ready = true;
      await refreshFeeOwnerStatus();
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
    feeLoading.connect = false;
  }
}

async function getScopedContract(write = false) {
  if (!currentContractAddress.value) {
    throw new Error(`未找到 ${feeScope.chain} / ${feeScope.network} 的 shared_payment 合约配置`);
  }
  if (currentFamily.value === 'evm') {
    const { ethers, provider, signer } = await getEvmContext(write);
    return new ethers.Contract(currentContractAddress.value, SHARED_PAYMENT_ABI as any, write ? signer : provider);
  }
  tronWalletState.contractAddress = currentContractAddress.value;
  return getSharedContract(SHARED_PAYMENT_ABI as any, currentContractAddress.value);
}

async function readContractValue(contract: any, method: string, args: any[] = []) {
  if (currentFamily.value === 'evm') {
    return contract[method](...args);
  }
  return contract[method](...args).call();
}

async function sendContractValue(contract: any, method: string, args: any[] = []) {
  if (currentFamily.value === 'evm') {
    const tx = await contract[method](...args);
    const receipt = await tx.wait();
    return String(receipt?.hash || tx?.hash || '').trim();
  }
  return String(await contract[method](...args).send() || '').trim();
}

function ensureScopedMerchantAddress() {
  if (currentFamily.value === 'evm') {
    return ensureEvmAddress(feeEditing.merchantWalletAddress, '商户钱包地址');
  }
  return ensureTronAddress(feeEditing.merchantWalletAddress, '商户钱包地址');
}

async function refreshFeeOwnerStatus() {
  if (!currentContractAddress.value) return false;
  if (currentFamily.value === 'evm') {
    const contract = await getScopedContract(false);
    const { walletAddress } = await getEvmContext(false);
    evmWalletState.walletAddress = walletAddress;
    evmWalletState.connected = Boolean(walletAddress);
    evmWalletState.ready = true;
    evmWalletState.ownerAddress = String(await readContractValue(contract, 'owner') || '').trim();
    evmWalletState.isOwner = Boolean(walletAddress) && sameEvmAddress(walletAddress, evmWalletState.ownerAddress);
    return evmWalletState.isOwner;
  }
  tronWalletState.contractAddress = currentContractAddress.value;
  await refreshTronOwnerStatus(SHARED_PAYMENT_ABI as any, currentContractAddress.value);
  return tronWalletState.isOwner;
}

function ensureOwnerPermission() {
  if (currentFamily.value === 'evm') {
    if (!evmWalletState.walletAddress) throw new Error('请先连接 EVM 钱包');
    if (!evmWalletState.ownerAddress) throw new Error('请先读取合约 owner');
    if (!evmWalletState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行此操作');
    return;
  }
  if (!tronWalletState.walletAddress) throw new Error('请先连接 TronLink 钱包');
  if (!tronWalletState.ownerAddress) throw new Error('请先读取合约 owner');
  if (!tronWalletState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行此操作');
}

async function fetchMerchantRates(silent = false) {
  if (!currentContractAddress.value) {
    resetFeeRateView();
    if (!silent) message.warning('当前链路未配置 shared_payment 合约');
    return;
  }
  if (!merchantAddressCompatible.value) {
    resetFeeRateView();
    return;
  }
  feeLoading.read = true;
  try {
    await refreshFeeOwnerStatus();
    const contract = await getScopedContract(false);
    const merchantAddress = ensureScopedMerchantAddress();
    const [paymentRate, withdrawRate] = await Promise.all([
      readContractValue(contract, 'getMerchantPaymentFeeRate', [merchantAddress]),
      readContractValue(contract, 'getMerchantWithdrawFeeRate', [merchantAddress]),
    ]);
    feeEditing.paymentEnabled = extractTupleValue(paymentRate, 'enabled', 0) === 'true';
    feeEditing.paymentConfigured = extractTupleValue(paymentRate, 'configuredRate', 1);
    feeEditing.paymentEffective = extractTupleValue(paymentRate, 'effectiveRate', 2);
    feeEditing.withdrawEnabled = extractTupleValue(withdrawRate, 'enabled', 0) === 'true';
    feeEditing.withdrawConfigured = extractTupleValue(withdrawRate, 'configuredRate', 1);
    feeEditing.withdrawEffective = extractTupleValue(withdrawRate, 'effectiveRate', 2);
  } catch (error: any) {
    if (!silent) {
      message.error(error?.message || '查询商户费率失败');
    }
  } finally {
    feeLoading.read = false;
  }
}

async function runOwnerAction(actionName: string, runner: () => Promise<string>) {
  feeLoading.write = true;
  try {
    await refreshFeeOwnerStatus();
    ensureOwnerPermission();
    const txid = await runner();
    message.success(`${actionName} 已提交: ${txid}`);
    await fetchMerchantRates(true);
  } catch (error: any) {
    message.error(error?.message || `${actionName} 失败`);
  } finally {
    feeLoading.write = false;
  }
}

function setMerchantPaymentFeeRate() {
  runOwnerAction('设置商户支付费率', async () => {
    const contract = await getScopedContract(true);
    const merchantAddress = ensureScopedMerchantAddress();
    return sendContractValue(contract, 'setMerchantPaymentFeeRate', [
      merchantAddress,
      Number(feeEditing.merchantPaymentFeeRate || 0),
    ]);
  });
}

function clearMerchantPaymentFeeRate() {
  runOwnerAction('清除商户支付费率', async () => {
    const contract = await getScopedContract(true);
    const merchantAddress = ensureScopedMerchantAddress();
    return sendContractValue(contract, 'clearMerchantPaymentFeeRate', [merchantAddress]);
  });
}

function setMerchantWithdrawFeeRate() {
  runOwnerAction('设置商户提现费率', async () => {
    const contract = await getScopedContract(true);
    const merchantAddress = ensureScopedMerchantAddress();
    return sendContractValue(contract, 'setMerchantWithdrawFeeRate', [
      merchantAddress,
      Number(feeEditing.merchantWithdrawFeeRate || 0),
    ]);
  });
}

function clearMerchantWithdrawFeeRate() {
  runOwnerAction('清除商户提现费率', async () => {
    const contract = await getScopedContract(true);
    const merchantAddress = ensureScopedMerchantAddress();
    return sendContractValue(contract, 'clearMerchantWithdrawFeeRate', [merchantAddress]);
  });
}

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listMerchants(query);
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

async function openMerchantDetail(record: any) {
  merchantDetailOpen.value = true;
  merchantDetailLoading.value = true;
  try {
    const detail = await adminApi.getMerchantDetail(record.merchantId);
    Object.assign(merchantDetail, detail || {});
  } catch (error: any) {
    message.error(error?.message || '加载商户详情失败');
  } finally {
    merchantDetailLoading.value = false;
  }
}

function openProjectLimitModal(record: any) {
  editingProjectLimit.merchantId = record.merchantId;
  editingProjectLimit.projectLimit = Number(record.projectLimit || 2);
  projectLimitModalOpen.value = true;
}

async function openFeeModal(record: any) {
  if (!chainNetworks.value.length) {
    await loadChainOptions();
  }
  feeEditing.merchantId = String(record?.merchantId || '');
  feeEditing.merchantWalletAddress = String(record?.walletAddress || '');
  feeEditing.merchantPaymentFeeRate = 15;
  feeEditing.merchantWithdrawFeeRate = 15;
  resetFeeRateView();
  resolvePreferredScope(record);
  feeModalOpen.value = true;
}

async function submitProjectLimit() {
  await projectLimitFormRef.value?.validate();
  await adminApi.updateMerchantProjectLimit(
    editingProjectLimit.merchantId,
    Number(editingProjectLimit.projectLimit || 2),
  );
  projectLimitModalOpen.value = false;
  await fetchList();
}

async function toggleMerchantStatus(record: any) {
  if (String(record?.status || '') === 'active') {
    await adminApi.disableMerchant(record.merchantId);
    message.success('商户已禁用');
  } else {
    await adminApi.enableMerchant(record.merchantId);
    message.success('商户已启用');
  }
  await fetchList();
}

async function saveMerchantTier() {
  if (!merchantDetail.merchantId) return;
  tierSaving.value = true;
  try {
    await adminApi.updateMerchantTier(merchantDetail.merchantId, merchantDetail.tier);
    message.success('商户等级已更新');
    await Promise.all([fetchList(), openMerchantDetail({ merchantId: merchantDetail.merchantId })]);
  } finally {
    tierSaving.value = false;
  }
}

async function resetMerchantCreateRate() {
  if (!merchantDetail.merchantId) return;
  resetRateLoading.value = true;
  try {
    await adminApi.resetMerchantCreateRate(merchantDetail.merchantId);
    message.success('创建频控计数已重置');
    await openMerchantDetail({ merchantId: merchantDetail.merchantId });
  } finally {
    resetRateLoading.value = false;
  }
}

function resetQuery() {
  query.keyword = '';
  query.status = '';
  query.page = 1;
  fetchList();
}

const columns = [
  { title: '商户ID', dataIndex: 'merchantId', width: 200 },
  {
    title: '钱包地址',
    dataIndex: 'walletAddress',
    width: 240,
    customRender: ({ text }: any) => h(AddressToggleValue, { value: text || '', short: true }),
  },
  {
    title: '链',
    dataIndex: 'walletChain',
    width: 100,
    customRender: ({ text }: any) => h(Tag, { color: 'blue' }, () => String(text || '-').toUpperCase()),
  },
  { title: '等级', dataIndex: 'tier', width: 100 },
  {
    title: '状态',
    dataIndex: 'status',
    width: 100,
    customRender: ({ text }: any) => h(Tag, { color: text === 'active' ? 'green' : 'red' }, () => text),
  },
  { title: '项目上限', dataIndex: 'projectLimit', width: 100 },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'action',
    width: 440,
    customRender: ({ record }: any) =>
      h(Space, {}, () => [
        h(
          Button,
          {
            size: 'small',
            onClick: () => openMerchantDetail(record),
          },
          () => '详情',
        ),
        h(
          Button,
          {
            size: 'small',
            type: 'primary',
            ghost: true,
            onClick: () => openProjectLimitModal(record),
          },
          () => '项目上限',
        ),
        h(
          Button,
          {
            size: 'small',
            onClick: () => openFeeModal(record),
          },
          () => '商户费率',
        ),
        h(
          Button,
          {
            size: 'small',
            danger: String(record?.status || '') === 'active',
            type: String(record?.status || '') === 'active' ? 'default' : 'primary',
            ghost: String(record?.status || '') !== 'active',
            onClick: () => toggleMerchantStatus(record),
          },
          () => (String(record?.status || '') === 'active' ? '禁用商户' : '启用商户'),
        ),
      ]),
  },
];

watch(
  () => feeScope.chain,
  () => {
    if (!networkOptions.value.some((item) => item.value === feeScope.network)) {
      feeScope.network = networkOptions.value[0]?.value || '';
    }
  },
);

watch(
  () => [feeScope.chain, feeScope.network, feeModalOpen.value],
  async ([chain, network, open]) => {
    if (!open || !chain || !network) return;
    await loadFeeScopeResources();
    if (currentContractAddress.value && merchantAddressCompatible.value) {
      await fetchMerchantRates(true);
    } else {
      resetFeeRateView();
    }
  },
);

onMounted(async () => {
  await Promise.all([hydrateTronWalletState(), hydrateEvmWalletState(), loadChainOptions()]);
  await fetchList();
});
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="商户管理">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.keyword" placeholder="商户ID/钱包地址" allow-clear style="width: 240px" />
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 120px">
            <a-select-option value="active">active</a-select-option>
            <a-select-option value="disabled">disabled</a-select-option>
          </a-select>
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-tag color="blue">商户钱包已支持按链登录</a-tag>
          <a-tag color="purple">费率设置时再选择目标链路</a-tag>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="resetQuery">重置</a-button>
        </a-space>
      </template>

      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="merchantId"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1460 }"
      />
    </QueryTableSection>

    <FormActionModal
      v-model:open="projectLimitModalOpen"
      title="设置商户项目上限"
      ok-text="保存"
      @submit="submitProjectLimit"
    >
      <a-form ref="projectLimitFormRef" layout="vertical" :model="editingProjectLimit">
        <a-form-item label="商户ID">
          <a-input :value="editingProjectLimit.merchantId" disabled />
        </a-form-item>
        <a-form-item
          label="项目上限"
          name="projectLimit"
          :rules="[
            { required: true, message: '请输入项目上限' },
            { type: 'number', min: 1, message: '至少为1' },
          ]"
        >
          <a-input-number v-model:value="editingProjectLimit.projectLimit" :min="1" style="width: 100%" />
        </a-form-item>
      </a-form>
    </FormActionModal>

    <a-modal v-model:open="merchantDetailOpen" title="商户详情与管理操作" :width="760" :footer="null">
      <a-spin :spinning="merchantDetailLoading">
        <a-descriptions bordered size="small" :column="2">
          <a-descriptions-item label="商户ID">{{ merchantDetail.merchantId || '-' }}</a-descriptions-item>
          <a-descriptions-item label="钱包地址">
            <AddressToggleValue :value="merchantDetail.walletAddress || ''" />
          </a-descriptions-item>
          <a-descriptions-item label="钱包链">
            <a-tag color="blue">{{ String(merchantDetail.walletChain || '-').toUpperCase() }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="状态">
            <a-tag :color="merchantDetail.status === 'active' ? 'green' : 'red'">{{ merchantDetail.status || '-' }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="项目上限">{{ merchantDetail.projectLimit ?? '-' }}</a-descriptions-item>
          <a-descriptions-item label="频控窗口起始(ms)">
            {{ merchantDetail.projectCreateRateWindowStartedAt ?? 0 }}
          </a-descriptions-item>
          <a-descriptions-item label="窗口内创建次数">
            {{ merchantDetail.projectCreateRateCount ?? 0 }}
          </a-descriptions-item>
          <a-descriptions-item label="项目总数">{{ merchantDetail.stats?.projectTotal ?? 0 }}</a-descriptions-item>
          <a-descriptions-item label="活跃项目">{{ merchantDetail.stats?.activeProjectTotal ?? 0 }}</a-descriptions-item>
          <a-descriptions-item label="订单总数">{{ merchantDetail.stats?.orderTotal ?? 0 }}</a-descriptions-item>
          <a-descriptions-item label="支付总数">{{ merchantDetail.stats?.paymentTotal ?? 0 }}</a-descriptions-item>
          <a-descriptions-item label="提现总数">{{ merchantDetail.stats?.withdrawalTotal ?? 0 }}</a-descriptions-item>
        </a-descriptions>

        <a-divider orientation="left">运营操作</a-divider>
        <a-space wrap>
          <a-select v-model:value="merchantDetail.tier" style="width: 140px">
            <a-select-option value="normal">normal</a-select-option>
            <a-select-option value="vip">vip</a-select-option>
          </a-select>
          <a-button type="primary" :loading="tierSaving" @click="saveMerchantTier">保存等级</a-button>
          <a-button :loading="resetRateLoading" @click="resetMerchantCreateRate">重置创建频控</a-button>
        </a-space>
      </a-spin>
    </a-modal>

    <FormActionModal
      v-model:open="feeModalOpen"
      :width="920"
      title="商户费率设置（按链路作用域）"
      ok-text="关闭"
      @submit="() => { feeModalOpen = false; }"
    >
      <a-form layout="vertical">
        <a-alert
          type="info"
          show-icon
          style="margin-bottom: 12px"
          :message="currentFamily === 'evm' ? '当前为 EVM 商户费率控制' : '当前为 Tron 商户费率控制'"
          :description="currentFamily === 'evm'
            ? '会使用当前选择的 EVM 链网络和浏览器注入钱包，读取或设置 shared_payment 合约里的商户费率。'
            : '会使用当前选择的 Tron 链网络和 TronLink 钱包，读取或设置 shared_payment 合约里的商户费率。'"
        />
        <a-alert
          v-if="!currentContractAddress"
          type="warning"
          show-icon
          style="margin-bottom: 12px"
          message="当前链路未配置 shared_payment 合约"
          description="请先在系统链配置中补齐对应 chain / network 的 shared_payment 合约地址。"
        />
        <a-alert
          v-else-if="!merchantAddressCompatible"
          type="warning"
          show-icon
          style="margin-bottom: 12px"
          message="商户钱包地址与当前链族不匹配"
          :description="`当前商户钱包为 ${feeEditing.merchantWalletAddress || '-'}，请切换到正确的 chain / network 后再读取或写入费率。`"
        />

        <a-row :gutter="12">
          <a-col :span="8">
            <a-form-item label="目标链">
              <a-select v-model:value="feeScope.chain" :options="chainOptions" placeholder="选择链" />
            </a-form-item>
          </a-col>
          <a-col :span="8">
            <a-form-item label="目标网络">
              <a-select v-model:value="feeScope.network" :options="networkOptions" placeholder="选择网络" />
            </a-form-item>
          </a-col>
          <a-col :span="8" class="form-action-end">
            <a-space>
              <a-button type="primary" :loading="feeLoading.connect" @click="connectFeeWallet">连接当前链钱包</a-button>
              <a-button :loading="feeLoading.read" @click="fetchMerchantRates()">查询当前费率</a-button>
            </a-space>
          </a-col>
        </a-row>

        <a-descriptions bordered size="small" :column="2" style="margin-bottom: 12px">
          <a-descriptions-item label="作用域">{{ scopeTagText }}</a-descriptions-item>
          <a-descriptions-item label="共享合约">
            <AddressToggleValue :value="currentContractAddress || ''" short />
          </a-descriptions-item>
          <a-descriptions-item label="当前钱包">
            <AddressToggleValue :value="currentWalletState.walletAddress || ''" short />
          </a-descriptions-item>
          <a-descriptions-item label="owner 状态">
            <a-tag :color="ownerTagColor">
              {{ currentWalletState.isOwner ? '当前钱包=owner' : '当前钱包不是owner' }}
            </a-tag>
          </a-descriptions-item>
        </a-descriptions>

        <a-form-item label="商户ID">
          <a-input :value="feeEditing.merchantId" disabled />
        </a-form-item>
        <a-form-item label="商户钱包地址">
          <a-input v-model:value="feeEditing.merchantWalletAddress" />
        </a-form-item>
        <a-space wrap style="margin-bottom: 12px">
          <a-tag color="blue">支付启用: {{ feeEditing.paymentEnabled ? '是' : '否' }}</a-tag>
          <a-tag color="cyan">支付配置: {{ feeEditing.paymentConfigured }}</a-tag>
          <a-tag color="purple">支付生效: {{ feeEditing.paymentEffective }}</a-tag>
          <a-tag color="orange">提现启用: {{ feeEditing.withdrawEnabled ? '是' : '否' }}</a-tag>
          <a-tag color="magenta">提现配置: {{ feeEditing.withdrawConfigured }}</a-tag>
          <a-tag color="green">提现生效: {{ feeEditing.withdrawEffective }}</a-tag>
        </a-space>

        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="商户支付费率(bps)">
              <a-input-number v-model:value="feeEditing.merchantPaymentFeeRate" :min="0" :max="9500" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="12" class="form-action-end">
            <a-space>
              <a-button
                type="primary"
                :loading="feeLoading.write"
                :disabled="!currentContractAddress || !merchantAddressCompatible"
                @click="setMerchantPaymentFeeRate"
              >
                设置支付费率
              </a-button>
              <a-button
                :loading="feeLoading.write"
                :disabled="!currentContractAddress || !merchantAddressCompatible"
                @click="clearMerchantPaymentFeeRate"
              >
                清除
              </a-button>
            </a-space>
          </a-col>
        </a-row>

        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="商户提现费率(bps)">
              <a-input-number v-model:value="feeEditing.merchantWithdrawFeeRate" :min="0" :max="9500" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="12" class="form-action-end">
            <a-space>
              <a-button
                type="primary"
                :loading="feeLoading.write"
                :disabled="!currentContractAddress || !merchantAddressCompatible"
                @click="setMerchantWithdrawFeeRate"
              >
                设置提现费率
              </a-button>
              <a-button
                :loading="feeLoading.write"
                :disabled="!currentContractAddress || !merchantAddressCompatible"
                @click="clearMerchantWithdrawFeeRate"
              >
                清除
              </a-button>
            </a-space>
          </a-col>
        </a-row>
      </a-form>
    </FormActionModal>
  </div>
</template>
