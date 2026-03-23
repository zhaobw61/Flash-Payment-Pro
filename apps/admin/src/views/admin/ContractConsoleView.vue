<script setup lang="ts">
import { computed, onMounted, reactive, ref, watch } from 'vue';
import { message } from 'ant-design-vue';

import { adminApi } from '#/api';
import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';
import FormActionModal from './components/FormActionModal.vue';
import AddressToggleValue from './components/AddressToggleValue.vue';
import CopyTextValue from './components/CopyTextValue.vue';
import {
  connectTronWallet,
  ensureAddress as ensureTronAddress,
  getSharedContract,
  hydrateTronWalletState,
  refreshOwnerStatus as refreshTronOwnerStatus,
  toDisplayAddress,
  tronWalletState,
} from '#/utils/tron-wallet';

const NATIVE_TOKEN_HEX = '410000000000000000000000000000000000000000';
const EVM_NATIVE_TOKEN = '0x0000000000000000000000000000000000000000';

const loading = reactive({
  connect: false,
  read: false,
  write: false,
  history: false,
  contractConfig: false,
  networkConfig: false,
});

const scope = reactive({
  chain: '',
  network: '',
});

const chainNetworks = ref<any[]>([]);
const chainContracts = ref<any[]>([]);
const tokenOptions = ref<any[]>([]);
const ownerWithdrawals = ref<any[]>([]);
const resultModalOpen = ref(false);
const resultText = ref('');
const withdrawOpen = ref(false);
const contractConfigOpen = ref(false);
const networkConfigOpen = ref(false);

const contractConfigForm = reactive({
  contractType: 'shared_payment',
  address: '',
  version: 'v1',
  abiKey: '',
  status: 'active',
  deployedAt: '',
});

const networkConfigForm = reactive({
  family: 'tron',
  chainId: '',
  rpcUrl: '',
  apiKey: '',
  writePrivateKey: '',
  signerPrivateKey: '',
  explorerBaseUrl: '',
  nativeToken: 'TRX',
  confirmations: 1,
  status: 'active',
  isDefault: false,
  sort: 100,
});

const evmWalletState = reactive({
  walletAddress: '',
  ownerAddress: '',
  isOwner: false,
  connected: false,
  ready: false,
});

const viewState = reactive({
  signerAddress: '',
  paused: false,
  paymentFeeRate: '0',
  withdrawFeeRate: '0',
  ownerNativeFeeBalance: '0',
  ownerNativeFeeBalanceDisplay: '0',
  ownerFeeRows: [] as Array<{
    code: string;
    decimals: number;
    balanceSun: string;
    balanceDisplay: string;
    contractAddress: string;
    contractAddressRaw: string;
    isNative: boolean;
  }>,
});

const form = reactive({
  setPaymentFeeRate: 15,
  setWithdrawFeeRate: 15,
});

const withdrawForm = reactive({
  tokenCode: '',
  amount: '',
  toAddress: '',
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

function ensureEvmAddress(address: string, fieldName: string) {
  const raw = String(address || '').trim();
  if (!raw) throw new Error(`${fieldName} 不能为空`);
  if (!/^0x[0-9a-fA-F]{40}$/.test(raw)) throw new Error(`${fieldName} 不是有效的 EVM 地址`);
  return raw;
}

function toPlainText(value: any) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object' && typeof value.toString === 'function') return value.toString();
  return String(value);
}

function formatAddressByFamily(value: any, family: string) {
  const raw = toPlainText(value);
  if (!raw) return '';
  return family === 'tron' ? toDisplayAddress(raw) : raw;
}

function formatUnits(raw: string, decimals = 6) {
  const text = String(raw || '0').trim();
  if (!/^\d+$/.test(text)) return text || '0';
  const padded = text.padStart(decimals + 1, '0');
  const intPart = padded.slice(0, -decimals).replace(/^0+(?=\d)/, '');
  const fracPart = padded.slice(-decimals).replace(/0+$/, '');
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

function toUnits(value: string, decimals = 6) {
  const text = String(value || '').trim();
  if (!text) return '';
  if (!/^\d+(\.\d+)?$/.test(text)) return '';
  const [wholeRaw = '0', fractionRaw = ''] = text.split('.');
  const whole = wholeRaw.replace(/^0+(?=\d)/, '') || '0';
  const frac = `${fractionRaw}${'0'.repeat(decimals)}`.slice(0, decimals);
  const units = `${whole}${frac}`.replace(/^0+(?=\d)/, '');
  return units || '0';
}

function toNumber(value: string) {
  const n = Number(String(value || '').trim());
  return Number.isFinite(n) ? n : NaN;
}

function resetViewState() {
  viewState.signerAddress = '';
  viewState.paused = false;
  viewState.paymentFeeRate = '0';
  viewState.withdrawFeeRate = '0';
  viewState.ownerNativeFeeBalance = '0';
  viewState.ownerNativeFeeBalanceDisplay = '0';
  viewState.ownerFeeRows = [];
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
const ownerTagColor = computed(() => (currentWalletState.value.isOwner ? 'green' : 'red'));
const walletTagColor = computed(() => (currentWalletState.value.connected ? 'green' : 'default'));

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

const withdrawTokenOptions = computed(() =>
  viewState.ownerFeeRows.map((row) => ({
    label: `${row.code}（可提 ${row.balanceDisplay}）`,
    value: row.code,
  })),
);

const selectedWithdrawRow = computed(
  () =>
    viewState.ownerFeeRows.find(
      (row) => String(row.code || '').toUpperCase() === String(withdrawForm.tokenCode || '').toUpperCase(),
    ) || null,
);

const nativeTokenDecimals = computed(() => {
  const nativeCode = String(currentNetworkConfig.value?.nativeToken || '').trim().toUpperCase();
  const nativeToken = tokenOptions.value.find(
    (item) =>
      Boolean(item?.isNative)
      || String(item?.code || '').trim().toUpperCase() === nativeCode,
  );
  return Number(nativeToken?.decimals || 6);
});

const ownerWithdrawalColumns = [
  { title: '提现ID', dataIndex: 'withdrawalId', key: 'withdrawalId', width: 190 },
  { title: '链', dataIndex: 'chain', key: 'chain', width: 90 },
  { title: '网络', dataIndex: 'network', key: 'network', width: 110 },
  { title: '币种', dataIndex: 'token', key: 'token', width: 90 },
  { title: '金额', dataIndex: 'amount', key: 'amount', width: 120 },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '到账地址', dataIndex: 'toAddress', key: 'toAddress', width: 240 },
  { title: '交易哈希', dataIndex: 'txid', key: 'txid', width: 360 },
  { title: '时间', dataIndex: 'createdAt', key: 'createdAt', width: 180 },
];

const ownerBalanceColumns = [
  { title: '币种', dataIndex: 'code', key: 'code', width: 100 },
  { title: '可提手续费(展示)', dataIndex: 'balanceDisplay', key: 'balanceDisplay', width: 180 },
  { title: '可提手续费(最小单位)', dataIndex: 'balanceSun', key: 'balanceSun', width: 200 },
  { title: '代币地址', dataIndex: 'contractAddress', key: 'contractAddress', width: 320 },
  { title: '操作', key: 'actions', width: 140 },
];

async function loadChainOptions() {
  const resp = await adminApi.listAdminChainNetworks({ includeInactive: true });
  chainNetworks.value = resp?.items || [];
  if (!scope.chain || !scope.network) {
    const defaultItem = chainNetworks.value.find((item) => item?.isDefault) || chainNetworks.value[0] || null;
    scope.chain = String(defaultItem?.chain || '').trim();
    scope.network = String(defaultItem?.network || '').trim();
  }
}

function openNetworkConfigModal() {
  const current = currentNetworkConfig.value || null;
  networkConfigForm.family = String(current?.family || scope.chain || 'tron').trim().toLowerCase();
  networkConfigForm.chainId = String(current?.chainId || '').trim();
  networkConfigForm.rpcUrl = String(current?.rpcUrl || '').trim();
  networkConfigForm.apiKey = '';
  networkConfigForm.writePrivateKey = '';
  networkConfigForm.signerPrivateKey = '';
  networkConfigForm.explorerBaseUrl = String(current?.explorerBaseUrl || '').trim();
  networkConfigForm.nativeToken = String(current?.nativeToken || 'TRX').trim().toUpperCase();
  networkConfigForm.confirmations = Number(current?.confirmations || 1);
  networkConfigForm.status = String(current?.status || 'active').trim().toLowerCase();
  networkConfigForm.isDefault = Boolean(current?.isDefault);
  networkConfigForm.sort = Number(current?.sort ?? 100);
  networkConfigOpen.value = true;
}

async function submitNetworkConfig() {
  if (!scope.chain || !scope.network) {
    message.warning('请先选择链和网络');
    return;
  }
  if (!networkConfigForm.family || !networkConfigForm.chainId || !networkConfigForm.rpcUrl || !networkConfigForm.nativeToken) {
    message.warning('family / chainId / rpcUrl / nativeToken 不能为空');
    return;
  }

  loading.networkConfig = true;
  try {
    const payload: Record<string, any> = {
      chain: scope.chain,
      network: scope.network,
      family: String(networkConfigForm.family || scope.chain).trim().toLowerCase(),
      chainId: String(networkConfigForm.chainId || '').trim(),
      rpcUrl: String(networkConfigForm.rpcUrl || '').trim(),
      explorerBaseUrl: String(networkConfigForm.explorerBaseUrl || '').trim(),
      nativeToken: String(networkConfigForm.nativeToken || '').trim().toUpperCase(),
      confirmations: Number(networkConfigForm.confirmations || 0),
      status: String(networkConfigForm.status || 'active').trim().toLowerCase(),
      isDefault: Boolean(networkConfigForm.isDefault),
      sort: Number(networkConfigForm.sort || 100),
    };
    const apiKey = String(networkConfigForm.apiKey || '').trim();
    const writePrivateKey = String(networkConfigForm.writePrivateKey || '').trim();
    const signerPrivateKey = String(networkConfigForm.signerPrivateKey || '').trim();
    if (apiKey) payload.apiKey = apiKey;
    if (writePrivateKey) payload.writePrivateKey = writePrivateKey;
    if (signerPrivateKey) payload.signerPrivateKey = signerPrivateKey;

    await adminApi.upsertAdminChainNetwork(payload);
    message.success('链网络配置已保存');
    networkConfigOpen.value = false;
    await loadChainOptions();
    await loadScopeResources();
    await refreshContractState();
  } catch (error: any) {
    message.error(error?.message || '保存链网络配置失败');
  } finally {
    loading.networkConfig = false;
  }
}

async function loadScopeResources() {
  if (!scope.chain || !scope.network) {
    chainContracts.value = [];
    tokenOptions.value = [];
    resetViewState();
    return;
  }
  const [contractsResp, tokenResp] = await Promise.all([
    adminApi.listAdminChainContracts({ includeInactive: true, chain: scope.chain, network: scope.network }),
    adminApi.listTokenOptions({ includeInactive: true, chain: scope.chain, network: scope.network }),
  ]);
  chainContracts.value = contractsResp?.items || [];
  tokenOptions.value = tokenResp?.items || [];
}

function openContractConfigModal() {
  const current = currentContract.value || null;
  contractConfigForm.contractType = String(current?.contractType || 'shared_payment').trim() || 'shared_payment';
  contractConfigForm.address = String(current?.address || '').trim();
  contractConfigForm.version = String(current?.version || 'v1').trim() || 'v1';
  contractConfigForm.abiKey = String(current?.abiKey || '').trim();
  contractConfigForm.status = String(current?.status || 'active').trim() || 'active';
  contractConfigForm.deployedAt = String(current?.deployedAt || '').trim();
  contractConfigOpen.value = true;
}

async function submitContractConfig() {
  if (!scope.chain || !scope.network) {
    message.warning('请先选择链和网络');
    return;
  }
  if (!contractConfigForm.contractType) {
    message.warning('合约类型不能为空');
    return;
  }
  if (!contractConfigForm.address) {
    message.warning('合约地址不能为空');
    return;
  }

  loading.contractConfig = true;
  try {
    await adminApi.upsertAdminChainContract({
      chain: scope.chain,
      network: scope.network,
      contractType: contractConfigForm.contractType,
      address: String(contractConfigForm.address || '').trim(),
      version: String(contractConfigForm.version || 'v1').trim() || 'v1',
      abiKey: String(contractConfigForm.abiKey || '').trim(),
      status: String(contractConfigForm.status || 'active').trim() || 'active',
      deployedAt: String(contractConfigForm.deployedAt || '').trim(),
    });
    message.success('合约配置已保存');
    contractConfigOpen.value = false;
    await loadScopeResources();
    await refreshContractState();
  } catch (error: any) {
    message.error(error?.message || '保存合约配置失败');
  } finally {
    loading.contractConfig = false;
  }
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

async function connectCurrentWallet() {
  loading.connect = true;
  try {
    if (currentFamily.value === 'evm') {
      const { walletAddress } = await getEvmContext(true);
      evmWalletState.walletAddress = walletAddress;
      evmWalletState.connected = Boolean(walletAddress);
      evmWalletState.ready = true;
      await refreshOwnerStatus();
      message.success(`已连接 EVM 钱包：${walletAddress}`);
      return;
    }
    const wallet = await connectTronWallet();
    await refreshTronOwnerStatus(SHARED_PAYMENT_ABI as any, currentContractAddress.value);
    message.success(`已连接 TronLink：${wallet}`);
  } catch (error: any) {
    message.error(error?.message || '连接钱包失败');
  } finally {
    loading.connect = false;
  }
}

async function getScopedContract(write = false) {
  const address = currentContractAddress.value;
  if (!address) throw new Error(`未找到 ${scope.chain} / ${scope.network} 的 shared_payment 合约配置`);
  if (currentFamily.value === 'evm') {
    const { ethers, provider, signer } = await getEvmContext(write);
    return new ethers.Contract(address, SHARED_PAYMENT_ABI as any, write ? signer : provider);
  }
  tronWalletState.contractAddress = address;
  return getSharedContract(SHARED_PAYMENT_ABI as any, address);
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

async function refreshOwnerStatus() {
  if (!currentContractAddress.value) return false;
  if (currentFamily.value === 'evm') {
    const contract = await getScopedContract(false);
    const { walletAddress } = await getEvmContext(false);
    evmWalletState.walletAddress = walletAddress;
    evmWalletState.connected = Boolean(walletAddress);
    evmWalletState.ready = true;
    const owner = await readContractValue(contract, 'owner');
    evmWalletState.ownerAddress = formatAddressByFamily(owner, 'evm');
    evmWalletState.isOwner =
      Boolean(evmWalletState.walletAddress)
      && sameEvmAddress(evmWalletState.walletAddress, evmWalletState.ownerAddress);
    return evmWalletState.isOwner;
  }
  await refreshTronOwnerStatus(SHARED_PAYMENT_ABI as any, currentContractAddress.value);
  return tronWalletState.isOwner;
}

function ensureOwnerPermission() {
  if (currentFamily.value === 'evm') {
    if (!evmWalletState.walletAddress) throw new Error('请先连接 EVM 钱包');
    if (!evmWalletState.ownerAddress) throw new Error('请先读取合约状态');
    if (!evmWalletState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行写操作');
    return;
  }
  if (!tronWalletState.walletAddress) throw new Error('请先连接 TronLink 钱包');
  if (!tronWalletState.ownerAddress) throw new Error('请先读取合约状态');
  if (!tronWalletState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行写操作');
}

async function refreshContractState() {
  if (!scope.chain || !scope.network) return;
  if (!currentContractAddress.value) {
    resetViewState();
    return;
  }

  loading.read = true;
  try {
    await refreshOwnerStatus();
    const contract = await getScopedContract(false);
    const nativeTokenFallback = currentFamily.value === 'tron' ? NATIVE_TOKEN_HEX : EVM_NATIVE_TOKEN;
    const [
      signer,
      paused,
      paymentFeeRate,
      withdrawFeeRate,
      nativeToken,
      ownerNativeFeeBalance,
    ] = await Promise.all([
      readContractValue(contract, 'signer'),
      readContractValue(contract, 'paused'),
      readContractValue(contract, 'paymentFeeRate'),
      readContractValue(contract, 'withdrawFeeRate'),
      readContractValue(contract, 'NATIVE_TOKEN'),
      readContractValue(contract, 'getOwnerFeeBalance', [await readContractValue(contract, 'NATIVE_TOKEN').catch(() => nativeTokenFallback)]),
    ]);

    const normalizedNativeToken = String(toPlainText(nativeToken) || nativeTokenFallback).trim() || nativeTokenFallback;
    const ownerFeeRows = await Promise.all(
      tokenOptions.value.map(async (token: any) => {
        const code = String(token?.code || '').toUpperCase();
        const decimals = Number(token?.decimals || 6);
        const isNative = Boolean(token?.isNative || code === String(currentNetworkConfig.value?.nativeToken || '').toUpperCase());
        const tokenAddress = isNative ? normalizedNativeToken : String(token?.contractAddress || '').trim();
        const balanceSun = toPlainText(
          tokenAddress ? await readContractValue(contract, 'getOwnerFeeBalance', [tokenAddress]) : '0',
        );
        return {
          code: code || (isNative ? String(currentNetworkConfig.value?.nativeToken || 'NATIVE') : 'TOKEN'),
          decimals,
          balanceSun,
          balanceDisplay: formatUnits(balanceSun, decimals),
          contractAddress: isNative ? '-' : formatAddressByFamily(tokenAddress, currentFamily.value),
          contractAddressRaw: isNative ? normalizedNativeToken : tokenAddress,
          isNative,
        };
      }),
    );

    viewState.signerAddress = formatAddressByFamily(signer, currentFamily.value);
    viewState.paused = String(toPlainText(paused)) === 'true' || paused === true;
    viewState.paymentFeeRate = toPlainText(paymentFeeRate);
    viewState.withdrawFeeRate = toPlainText(withdrawFeeRate);
    viewState.ownerNativeFeeBalance = toPlainText(ownerNativeFeeBalance);
    viewState.ownerNativeFeeBalanceDisplay = formatUnits(viewState.ownerNativeFeeBalance, nativeTokenDecimals.value);
    viewState.ownerFeeRows = ownerFeeRows;
    if (!ownerFeeRows.some((row) => String(row.code || '').toUpperCase() === String(withdrawForm.tokenCode || '').toUpperCase())) {
      withdrawForm.tokenCode = String(ownerFeeRows[0]?.code || '');
    }
  } catch (error: any) {
    message.error(error?.message || '读取合约状态失败');
  } finally {
    loading.read = false;
  }
}

async function runOwnerAction(actionName: string, runner: () => Promise<string>) {
  loading.write = true;
  try {
    await refreshOwnerStatus();
    ensureOwnerPermission();
    const txid = await runner();
    resultText.value = `${actionName} 成功\n交易哈希: ${txid}`;
    resultModalOpen.value = true;
    message.success(`${actionName} 已提交`);
    await Promise.all([refreshContractState(), loadOwnerWithdrawalHistory()]);
    return true;
  } catch (error: any) {
    message.error(error?.message || `${actionName} 失败`);
    return false;
  } finally {
    loading.write = false;
  }
}

async function loadOwnerWithdrawalHistory() {
  if (!scope.chain || !scope.network) return;
  loading.history = true;
  try {
    const pageData = await adminApi.listWithdrawals({
      merchantId: '__admin__',
      source: 'admin_console',
      chain: scope.chain,
      network: scope.network,
      page: 1,
      pageSize: 50,
    });
    ownerWithdrawals.value = (pageData?.items || []).filter((item: any) => item && typeof item === 'object');
  } catch (error: any) {
    message.error(error?.message || '加载管理员提现记录失败');
  } finally {
    loading.history = false;
  }
}

async function recordOwnerWithdrawal(payload: {
  token: string;
  tokenAddress: string;
  tokenDecimals: number;
  amount: string;
  amountSun: string;
  toAddress: string;
  txid: string;
}) {
  await adminApi.createAdminSettlementWithdrawal({
    ...payload,
    chain: scope.chain,
    network: scope.network,
    status: 'submitted',
    walletAddress: String(currentWalletState.value.walletAddress || '').trim(),
    contractAddress: currentContractAddress.value,
  });
}

function setGlobalPaymentFee() {
  runOwnerAction('设置全局支付费率', async () => {
    const contract = await getScopedContract(true);
    return sendContractValue(contract, 'setPaymentFeeRate', [Number(form.setPaymentFeeRate || 0)]);
  });
}

function setGlobalWithdrawFee() {
  runOwnerAction('设置全局提现费率', async () => {
    const contract = await getScopedContract(true);
    return sendContractValue(contract, 'setWithdrawFeeRate', [Number(form.setWithdrawFeeRate || 0)]);
  });
}

function pauseContract() {
  runOwnerAction('暂停合约', async () => {
    const contract = await getScopedContract(true);
    return sendContractValue(contract, 'pause');
  });
}

function unpauseContract() {
  runOwnerAction('恢复合约', async () => {
    const contract = await getScopedContract(true);
    return sendContractValue(contract, 'unpause');
  });
}

function openWithdrawModal(tokenCode?: string) {
  const firstRow = viewState.ownerFeeRows[0] || null;
  withdrawForm.tokenCode = String(tokenCode || firstRow?.code || '').toUpperCase();
  withdrawForm.amount = '';
  withdrawForm.toAddress = String(currentWalletState.value.walletAddress || '').trim();
  withdrawOpen.value = true;
}

function openWithdrawByToken(tokenCode: string) {
  const code = String(tokenCode || '').toUpperCase();
  withdrawForm.tokenCode = code;
  withdrawForm.toAddress = String(currentWalletState.value.walletAddress || '').trim();
  withdrawForm.amount = String(
    viewState.ownerFeeRows.find((row) => String(row.code || '').toUpperCase() === code)?.balanceDisplay || '0',
  );
  withdrawOpen.value = true;
}

function fillWithdrawMax() {
  const row = selectedWithdrawRow.value;
  if (!row) {
    message.warning('请先选择币种');
    return;
  }
  withdrawForm.amount = String(row.balanceDisplay || '0');
}

async function submitOwnerWithdraw() {
  const row = selectedWithdrawRow.value;
  if (!row) {
    message.warning('请选择币种');
    return;
  }
  const to =
    currentFamily.value === 'evm'
      ? ensureEvmAddress(withdrawForm.toAddress, '到账地址')
      : ensureTronAddress(withdrawForm.toAddress, '到账地址');
  const requestAmount = toNumber(withdrawForm.amount);
  const maxAmount = toNumber(row.balanceDisplay || '0');
  if (!Number.isFinite(requestAmount) || requestAmount <= 0) {
    message.warning('提现金额无效');
    return;
  }
  if (Number.isFinite(maxAmount) && requestAmount > maxAmount) {
    message.warning('提现金额超过当前可提余额');
    return;
  }
  const amountSun = toUnits(withdrawForm.amount, Number(row.decimals || 6));
  if (!amountSun || amountSun === '0') {
    message.warning('提现金额无效');
    return;
  }

  const ok = await runOwnerAction(`提取 ${row.code} 手续费`, async () => {
    const contract = await getScopedContract(true);
    const tokenAddress = row.isNative
      ? currentFamily.value === 'evm'
        ? EVM_NATIVE_TOKEN
        : NATIVE_TOKEN_HEX
      : currentFamily.value === 'evm'
        ? ensureEvmAddress(row.contractAddressRaw, '代币地址')
        : ensureTronAddress(row.contractAddressRaw, '代币地址');
    const txid = row.isNative
      ? await sendContractValue(contract, 'ownerWithdrawTRXFees', [amountSun, to])
      : await sendContractValue(contract, 'ownerWithdrawTokenFees', [tokenAddress, amountSun, to]);
    try {
      await recordOwnerWithdrawal({
        token: String(row.code || (row.isNative ? String(currentNetworkConfig.value?.nativeToken || 'NATIVE') : 'TOKEN')),
        tokenAddress,
        tokenDecimals: Number(row.decimals || 6),
        amount: String(withdrawForm.amount || ''),
        amountSun,
        toAddress: to,
        txid,
      });
    } catch (error: any) {
      message.warning(error?.message || '提现已上链，但记录保存失败');
    }
    return txid;
  });
  if (ok) withdrawOpen.value = false;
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
    await Promise.all([refreshContractState(), loadOwnerWithdrawalHistory()]);
  },
);

onMounted(async () => {
  await hydrateTronWalletState();
  await hydrateEvmWalletState();
  await loadChainOptions();
  if (scope.chain && scope.network) {
    await loadScopeResources();
    await Promise.all([refreshContractState(), loadOwnerWithdrawalHistory()]);
  }
});
</script>

<template>
  <div class="merchant-page">
    <a-space direction="vertical" style="width: 100%" :size="16">
      <a-card :bordered="false" title="共享合约控制台（按链路作用域）">
        <a-alert
          type="info"
          show-icon
          style="margin-bottom: 12px"
          :message="currentFamily === 'evm' ? '当前为 EVM 合约控制台' : '当前为 Tron 合约控制台'"
          :description="currentFamily === 'evm'
            ? '管理员读写、手续费提取、owner 判断都会绑定当前选择的 EVM 链网络与浏览器注入钱包。'
            : '管理员读写、手续费提取、owner 判断都会绑定当前选择的 Tron 链网络与 TronLink 钱包。'"
        />

        <a-space wrap>
          <a-select
            v-model:value="scope.chain"
            style="width: 140px"
            placeholder="选择链"
            :options="chainOptions"
          />
          <a-select
            v-model:value="scope.network"
            style="width: 180px"
            placeholder="选择网络"
            :options="networkOptions"
          />
          <a-button @click="openNetworkConfigModal">配置当前链网络</a-button>
          <a-button @click="openContractConfigModal">配置当前链合约</a-button>
          <a-button type="primary" :loading="loading.connect" @click="connectCurrentWallet">连接当前链钱包</a-button>
          <a-button :loading="loading.read" @click="refreshContractState">读取合约状态</a-button>
          <a-tag color="blue">
            合约:
            <AddressToggleValue :value="currentContractAddress || ''" short />
          </a-tag>
          <a-tag :color="walletTagColor">
            钱包: {{ currentWalletState.connected ? '已连接' : '未连接' }}
          </a-tag>
        </a-space>

        <a-descriptions bordered size="small" :column="2" style="margin-top: 16px">
          <a-descriptions-item label="当前链路">
            {{ scope.chain || '-' }} / {{ scope.network || '-' }}
          </a-descriptions-item>
          <a-descriptions-item label="当前钱包">
            <AddressToggleValue :value="currentWalletState.walletAddress || ''" />
          </a-descriptions-item>
          <a-descriptions-item label="合约 owner">
            <AddressToggleValue :value="currentWalletState.ownerAddress || ''" />
            <a-tag style="margin-left: 8px" :color="ownerTagColor">
              {{ currentWalletState.isOwner ? '当前钱包=owner' : '当前钱包不是owner' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="签名地址">
            <AddressToggleValue :value="viewState.signerAddress || ''" />
          </a-descriptions-item>
          <a-descriptions-item label="暂停状态">
            <a-tag :color="viewState.paused ? 'red' : 'green'">
              {{ viewState.paused ? 'paused' : 'running' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="全局支付费率(bps)">{{ viewState.paymentFeeRate }}</a-descriptions-item>
          <a-descriptions-item label="全局提现费率(bps)">{{ viewState.withdrawFeeRate }}</a-descriptions-item>
          <a-descriptions-item :label="`owner ${currentNetworkConfig?.nativeToken || 'NATIVE'} 手续费余额(最小单位)`">
            {{ viewState.ownerNativeFeeBalance }}
          </a-descriptions-item>
          <a-descriptions-item :label="`owner ${currentNetworkConfig?.nativeToken || 'NATIVE'} 手续费余额(展示)`">
            {{ viewState.ownerNativeFeeBalanceDisplay }}
          </a-descriptions-item>
        </a-descriptions>

        <a-space style="margin-top: 12px">
          <a-button :loading="loading.read" @click="refreshContractState">查询余额</a-button>
          <a-button type="primary" @click="openWithdrawModal()">发起提现</a-button>
        </a-space>
        <a-table
          size="small"
          style="margin-top: 12px"
          :data-source="viewState.ownerFeeRows"
          :pagination="false"
          row-key="code"
          :scroll="{ x: 900 }"
          :columns="ownerBalanceColumns"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'contractAddress'">
              <AddressToggleValue v-if="!record.isNative" :value="record.contractAddress || ''" short />
              <span v-else class="mono">-</span>
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-button
                size="small"
                type="primary"
                ghost
                :disabled="Number(record.balanceDisplay || 0) <= 0"
                @click="openWithdrawByToken(record.code)"
              >
                全部提现
              </a-button>
            </template>
          </template>
        </a-table>
      </a-card>

      <a-row :gutter="[16, 16]">
        <a-col :xs="24">
          <a-card :bordered="false" title="全局费率与暂停控制">
            <a-space direction="vertical" style="width: 100%">
              <a-form layout="vertical">
                <a-row :gutter="12">
                  <a-col :span="12">
                    <a-form-item label="全局支付费率(bps)">
                      <a-input-number v-model:value="form.setPaymentFeeRate" :min="0" :max="9500" style="width: 100%" />
                    </a-form-item>
                  </a-col>
                  <a-col :span="12" class="form-action-end">
                    <a-button type="primary" :loading="loading.write" @click="setGlobalPaymentFee">
                      设置支付费率
                    </a-button>
                  </a-col>
                </a-row>
                <a-row :gutter="12">
                  <a-col :span="12">
                    <a-form-item label="全局提现费率(bps)">
                      <a-input-number v-model:value="form.setWithdrawFeeRate" :min="0" :max="9500" style="width: 100%" />
                    </a-form-item>
                  </a-col>
                  <a-col :span="12" class="form-action-end">
                    <a-button type="primary" :loading="loading.write" @click="setGlobalWithdrawFee">
                      设置提现费率
                    </a-button>
                  </a-col>
                </a-row>
              </a-form>
              <a-space>
                <a-button danger :loading="loading.write" @click="pauseContract">暂停合约</a-button>
                <a-button type="primary" ghost :loading="loading.write" @click="unpauseContract">
                  恢复合约
                </a-button>
              </a-space>
            </a-space>
          </a-card>
        </a-col>
      </a-row>

      <a-card :bordered="false" title="管理员提现记录">
        <template #extra>
          <a-button :loading="loading.history" @click="loadOwnerWithdrawalHistory">刷新</a-button>
        </template>
        <a-table
          size="small"
          :columns="ownerWithdrawalColumns"
          :data-source="ownerWithdrawals"
          :loading="loading.history"
          :pagination="false"
          :row-key="(record:any) => record.withdrawalId || record.txid || record._id"
          :scroll="{ x: 1380 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'withdrawalId'">
              <CopyTextValue :value="record.withdrawalId || '-'" />
            </template>
            <template v-else-if="column.key === 'toAddress'">
              <AddressToggleValue :value="record.toAddress || ''" short />
            </template>
            <template v-else-if="column.key === 'txid'">
              <CopyTextValue :value="record.txid || '-'" />
            </template>
          </template>
        </a-table>
      </a-card>
    </a-space>

    <FormActionModal
      v-model:open="networkConfigOpen"
      title="配置当前链网络"
      :loading="loading.networkConfig"
      ok-text="保存配置"
      @submit="submitNetworkConfig"
    >
      <a-form layout="vertical">
        <a-form-item label="作用域">
          <a-input :value="`${scope.chain || '-'} / ${scope.network || '-'}`" readonly />
        </a-form-item>
        <a-form-item label="链族 family">
          <a-select
            v-model:value="networkConfigForm.family"
            :options="[
              { label: 'tron', value: 'tron' },
              { label: 'evm', value: 'evm' },
            ]"
          />
        </a-form-item>
        <a-form-item label="Chain ID">
          <a-input v-model:value="networkConfigForm.chainId" placeholder="例如 3448148188 / 11155111" />
        </a-form-item>
        <a-form-item label="RPC URL">
          <a-input v-model:value="networkConfigForm.rpcUrl" placeholder="例如 https://nile.trongrid.io" />
        </a-form-item>
        <a-form-item label="API Key（可选）">
          <a-input-password v-model:value="networkConfigForm.apiKey" />
          <div style="margin-top: 6px; color: #6b7280; font-size: 12px">
            当前状态：{{ currentNetworkConfig?.apiKeyConfigured ? '已配置' : '未配置' }}；留空表示不修改。
          </div>
        </a-form-item>
        <a-form-item label="写私钥 writePrivateKey">
          <a-input-password v-model:value="networkConfigForm.writePrivateKey" />
          <div style="margin-top: 6px; color: #6b7280; font-size: 12px">
            当前状态：{{ currentNetworkConfig?.writePrivateKeyConfigured ? '已配置' : '未配置' }}；留空表示不修改。
          </div>
        </a-form-item>
        <a-form-item label="签名私钥 signerPrivateKey">
          <a-input-password v-model:value="networkConfigForm.signerPrivateKey" />
          <div style="margin-top: 6px; color: #6b7280; font-size: 12px">
            当前状态：{{ currentNetworkConfig?.signerPrivateKeyConfigured ? '已配置' : '未配置' }}；留空表示不修改。
          </div>
        </a-form-item>
        <a-form-item label="浏览器地址 explorerBaseUrl">
          <a-input v-model:value="networkConfigForm.explorerBaseUrl" placeholder="例如 https://nile.tronscan.org/#" />
        </a-form-item>
        <a-form-item label="原生币代码 nativeToken">
          <a-input v-model:value="networkConfigForm.nativeToken" placeholder="例如 TRX / ETH" />
        </a-form-item>
        <a-form-item label="确认数 confirmations">
          <a-input-number v-model:value="networkConfigForm.confirmations" :min="0" :max="1000" style="width: 100%" />
        </a-form-item>
        <a-form-item label="状态">
          <a-select
            v-model:value="networkConfigForm.status"
            :options="[
              { label: 'active', value: 'active' },
              { label: 'draft', value: 'draft' },
              { label: 'inactive', value: 'inactive' },
            ]"
          />
        </a-form-item>
        <a-form-item label="默认网络">
          <a-switch v-model:checked="networkConfigForm.isDefault" />
        </a-form-item>
        <a-form-item label="排序 sort">
          <a-input-number v-model:value="networkConfigForm.sort" :min="0" style="width: 100%" />
        </a-form-item>
      </a-form>
    </FormActionModal>

    <FormActionModal
      v-model:open="contractConfigOpen"
      title="配置当前链合约"
      :loading="loading.contractConfig"
      ok-text="保存配置"
      @submit="submitContractConfig"
    >
      <a-form layout="vertical">
        <a-form-item label="作用域">
          <a-input :value="`${scope.chain || '-'} / ${scope.network || '-'}`" readonly />
        </a-form-item>
        <a-form-item label="合约类型">
          <a-input v-model:value="contractConfigForm.contractType" placeholder="例如 shared_payment" />
        </a-form-item>
        <a-form-item label="合约地址">
          <a-input v-model:value="contractConfigForm.address" placeholder="Tron 或 EVM 合约地址" />
        </a-form-item>
        <a-form-item label="版本">
          <a-input v-model:value="contractConfigForm.version" placeholder="例如 v1" />
        </a-form-item>
        <a-form-item label="ABI Key">
          <a-input v-model:value="contractConfigForm.abiKey" placeholder="例如 shared_payment_evm" />
        </a-form-item>
        <a-form-item label="状态">
          <a-select
            v-model:value="contractConfigForm.status"
            :options="[
              { label: 'active', value: 'active' },
              { label: 'draft', value: 'draft' },
              { label: 'inactive', value: 'inactive' },
            ]"
          />
        </a-form-item>
        <a-form-item label="部署时间（ISO，可选）">
          <a-input v-model:value="contractConfigForm.deployedAt" placeholder="例如 2026-03-23T10:00:00.000Z" />
        </a-form-item>
      </a-form>
    </FormActionModal>

    <FormActionModal
      v-model:open="withdrawOpen"
      title="发起管理员提现"
      :loading="loading.write"
      ok-text="提交提现"
      @submit="submitOwnerWithdraw"
    >
      <a-form layout="vertical">
        <a-form-item label="作用域">
          <a-input :value="`${scope.chain || '-'} / ${scope.network || '-'}`" readonly />
        </a-form-item>
        <a-form-item label="币种">
          <a-select v-model:value="withdrawForm.tokenCode" :options="withdrawTokenOptions" placeholder="选择币种" />
        </a-form-item>
        <a-form-item label="代币地址">
          <AddressToggleValue v-if="!selectedWithdrawRow?.isNative" :value="selectedWithdrawRow?.contractAddressRaw || ''" />
          <a-input v-else value="-" readonly />
        </a-form-item>
        <a-form-item label="提现金额">
          <a-space style="width: 100%">
            <a-input v-model:value="withdrawForm.amount" placeholder="例如 1.5" />
            <a-button @click="fillWithdrawMax">MAX</a-button>
          </a-space>
          <div style="margin-top: 8px; color: #6b7280; font-size: 12px">
            可提余额: {{ selectedWithdrawRow?.balanceDisplay || '0' }} {{ selectedWithdrawRow?.code || '' }}
          </div>
        </a-form-item>
        <a-form-item label="到账地址">
          <a-input
            v-model:value="withdrawForm.toAddress"
            :placeholder="currentFamily === 'evm' ? '请输入 0x 开头地址' : '请输入 Tron 到账地址'"
          />
        </a-form-item>
      </a-form>
    </FormActionModal>

    <a-modal v-model:open="resultModalOpen" title="链上操作结果" :footer="null">
      <pre class="json-block">{{ resultText }}</pre>
    </a-modal>
  </div>
</template>
