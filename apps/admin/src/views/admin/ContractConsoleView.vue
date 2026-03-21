<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';

import { adminApi } from '#/api';
import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';
import FormActionModal from './components/FormActionModal.vue';
import AddressToggleValue from './components/AddressToggleValue.vue';
import CopyTextValue from './components/CopyTextValue.vue';
import {
  ensureAddress,
  getSharedContract,
  hydrateTronWalletState,
  refreshOwnerStatus,
  toDisplayAddress,
  toText,
  tronWalletState,
} from '#/utils/tron-wallet';

const NATIVE_TOKEN_HEX = '410000000000000000000000000000000000000000';

const loading = reactive({
  read: false,
  write: false,
  history: false,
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

const withdrawOpen = ref(false);
const withdrawForm = reactive({
  tokenCode: '',
  amount: '',
  toAddress: '',
});

const resultModalOpen = ref(false);
const resultText = ref('');
const ownerWithdrawals = ref<any[]>([]);

const ownerWithdrawalColumns = [
  { title: '提现ID', dataIndex: 'withdrawalId', key: 'withdrawalId', width: 190 },
  { title: '币种', dataIndex: 'token', key: 'token', width: 90 },
  { title: '金额', dataIndex: 'amount', key: 'amount', width: 120 },
  { title: '状态', dataIndex: 'status', key: 'status', width: 100 },
  { title: '到账地址', dataIndex: 'toAddress', key: 'toAddress', width: 220 },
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
  const parts = text.split('.');
  const wholeRaw = parts[0] || '0';
  const fractionRaw = parts[1] || '';
  const whole = wholeRaw.replace(/^0+(?=\d)/, '') || '0';
  const frac = `${fractionRaw}${'0'.repeat(decimals)}`.slice(0, decimals);
  const units = `${whole}${frac}`.replace(/^0+(?=\d)/, '');
  return units || '0';
}

function toNumber(value: string) {
  const n = Number(String(value || '').trim());
  return Number.isFinite(n) ? n : NaN;
}

function ensureOwnerPermission() {
  if (!tronWalletState.walletAddress) throw new Error('请先连接 TronLink 钱包');
  if (!tronWalletState.ownerAddress) throw new Error('请先读取合约状态');
  if (!tronWalletState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行写操作');
}

async function refreshContractState() {
  loading.read = true;
  try {
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const [signer, paused, paymentFeeRate, withdrawFeeRate, ownerNativeFeeBalance, tokenResp] = await Promise.all([
      contract.signer().call(),
      contract.paused().call(),
      contract.paymentFeeRate().call(),
      contract.withdrawFeeRate().call(),
      contract.getOwnerFeeBalance(NATIVE_TOKEN_HEX).call(),
      adminApi.listTokenOptions({ includeInactive: true }),
    ]);

    const tokenItems = tokenResp?.items || [];
    const ownerFeeRows = await Promise.all(
      tokenItems.map(async (token: any) => {
        const code = String(token?.code || '').toUpperCase();
        const decimals = Number(token?.decimals || 6);
        const isNative = Boolean(token?.isNative || code === 'TRX');
        const tokenAddress = isNative ? NATIVE_TOKEN_HEX : String(token?.contractAddress || '').trim();
        const balanceSunRaw = await contract.getOwnerFeeBalance(tokenAddress).call();
        const balanceSun = toText(balanceSunRaw);
        return {
          code: code || (isNative ? 'TRX' : 'TOKEN'),
          decimals,
          balanceSun,
          balanceDisplay: formatUnits(balanceSun, decimals),
          contractAddress: toDisplayAddress(String(token?.contractAddress || '')),
          contractAddressRaw: String(token?.contractAddress || ''),
          isNative,
        };
      }),
    );

    viewState.signerAddress = toDisplayAddress(toText(signer));
    viewState.paused = String(paused) === 'true' || paused === true;
    viewState.paymentFeeRate = toText(paymentFeeRate);
    viewState.withdrawFeeRate = toText(withdrawFeeRate);
    viewState.ownerNativeFeeBalance = toText(ownerNativeFeeBalance);
    viewState.ownerNativeFeeBalanceDisplay = formatUnits(viewState.ownerNativeFeeBalance, 6);
    viewState.ownerFeeRows = ownerFeeRows;
    if (!withdrawForm.tokenCode) {
      const firstRow = ownerFeeRows[0];
      if (firstRow) {
        withdrawForm.tokenCode = firstRow.code;
      }
    }
  } catch (error: any) {
    message.error(error?.message || '读取合约状态失败');
  } finally {
    loading.read = false;
  }
}

async function runOwnerAction(actionName: string, fn: () => Promise<any>) {
  loading.write = true;
  try {
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    ensureOwnerPermission();
    const txid = await fn();
    resultText.value = `${actionName} 成功\n交易哈希: ${toText(txid)}`;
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
  loading.history = true;
  try {
    const pageData = await adminApi.listWithdrawals({
      merchantId: '__admin__',
      source: 'admin_console',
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
  amount: string;
  amountSun: string;
  toAddress: string;
  txid: string;
}) {
  await adminApi.createAdminSettlementWithdrawal({
    ...payload,
    status: 'submitted',
    walletAddress: tronWalletState.walletAddress,
    contractAddress: tronWalletState.contractAddress,
  });
}

function setGlobalPaymentFee() {
  runOwnerAction('设置全局支付费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.setPaymentFeeRate(Number(form.setPaymentFeeRate || 0)).send();
  });
}

function setGlobalWithdrawFee() {
  runOwnerAction('设置全局提现费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.setWithdrawFeeRate(Number(form.setWithdrawFeeRate || 0)).send();
  });
}

function pauseContract() {
  runOwnerAction('暂停合约', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.pause().send();
  });
}

function unpauseContract() {
  runOwnerAction('恢复合约', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.unpause().send();
  });
}

function openWithdrawModal(tokenCode?: string) {
  const firstRow = viewState.ownerFeeRows[0] || null;
  const targetCode = String(tokenCode || firstRow?.code || '').toUpperCase();
  withdrawForm.tokenCode = targetCode;
  withdrawForm.amount = '';
  withdrawForm.toAddress = String(tronWalletState.walletAddress || '').trim();
  withdrawOpen.value = true;
}

function openWithdrawByToken(tokenCode: string) {
  const code = String(tokenCode || '').toUpperCase();
  withdrawForm.tokenCode = code;
  withdrawForm.toAddress = String(tronWalletState.walletAddress || '').trim();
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
  const to = ensureAddress(withdrawForm.toAddress, '到账地址');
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
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const txid = row.isNative
      ? await contract.ownerWithdrawTRXFees(amountSun, to).send()
      : await contract.ownerWithdrawTokenFees(ensureAddress(row.contractAddressRaw, '代币地址'), amountSun, to).send();
    try {
      await recordOwnerWithdrawal({
        token: String(row.code || (row.isNative ? 'TRX' : 'TOKEN')),
        tokenAddress: row.isNative ? NATIVE_TOKEN_HEX : String(row.contractAddressRaw || ''),
        amount: String(withdrawForm.amount || ''),
        amountSun,
        toAddress: to,
        txid: String(txid || ''),
      });
    } catch (error: any) {
      message.warning(error?.message || '提现已上链，但记录保存失败');
    }
    return txid;
  });
  if (ok) withdrawOpen.value = false;
}

const withdrawTokenOptions = computed(() =>
  viewState.ownerFeeRows
    .map((row) => ({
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

const ownerTagColor = computed(() => (tronWalletState.isOwner ? 'green' : 'red'));

onMounted(async () => {
  await hydrateTronWalletState();
  await Promise.all([refreshContractState(), loadOwnerWithdrawalHistory()]);
});
</script>

<template>
  <div class="merchant-page">
    <a-space direction="vertical" style="width: 100%" :size="16">
      <a-card :bordered="false" title="合约管理（仅 TronLink + 合约管理员）">
        <a-space wrap>
          <a-button :loading="loading.read" @click="refreshContractState">读取合约状态</a-button>
          <a-tag color="blue">
            合约:
            <AddressToggleValue :value="tronWalletState.contractAddress || ''" short />
          </a-tag>
        </a-space>

        <a-descriptions bordered size="small" :column="2" style="margin-top: 16px">
          <a-descriptions-item label="当前钱包"><AddressToggleValue :value="tronWalletState.walletAddress || ''" /></a-descriptions-item>
          <a-descriptions-item label="合约 owner">
            <AddressToggleValue :value="tronWalletState.ownerAddress || ''" />
            <a-tag style="margin-left: 8px" :color="ownerTagColor">
              {{ tronWalletState.isOwner ? '当前钱包=owner' : '当前钱包不是owner' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="签名地址"><AddressToggleValue :value="viewState.signerAddress || ''" /></a-descriptions-item>
          <a-descriptions-item label="暂停状态">
            <a-tag :color="viewState.paused ? 'red' : 'green'">{{ viewState.paused ? 'paused' : 'running' }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="全局支付费率(bps)">{{ viewState.paymentFeeRate }}</a-descriptions-item>
          <a-descriptions-item label="全局提现费率(bps)">{{ viewState.withdrawFeeRate }}</a-descriptions-item>
          <a-descriptions-item label="owner TRX 手续费余额(sun)">
            {{ viewState.ownerNativeFeeBalance }}
          </a-descriptions-item>
          <a-descriptions-item label="owner TRX 手续费余额(TRX)">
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
          :scroll="{ x: 1200 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'withdrawalId'">
              <CopyTextValue :value="record.withdrawalId || '-'" />
            </template>
            <template v-if="column.key === 'toAddress'">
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
      v-model:open="withdrawOpen"
      title="发起管理员提现"
      :loading="loading.write"
      ok-text="提交提现"
      @submit="submitOwnerWithdraw"
    >
      <a-form layout="vertical">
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
          <a-input v-model:value="withdrawForm.toAddress" placeholder="T 开头地址" />
        </a-form-item>
      </a-form>
    </FormActionModal>

    <a-modal v-model:open="resultModalOpen" title="链上操作结果" :footer="null">
      <pre class="json-block">{{ resultText }}</pre>
    </a-modal>
  </div>
</template>
