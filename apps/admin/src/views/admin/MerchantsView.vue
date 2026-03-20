<script setup lang="ts">
import { h, onMounted, reactive, ref } from 'vue';
import { Button, Space, Tag, message } from 'ant-design-vue';

import { adminApi } from '#/api';
import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';
import {
  ensureAddress,
  getSharedContract,
  hydrateTronWalletState,
  refreshOwnerStatus,
  toDisplayAddress,
  toText,
  tronWalletState,
} from '#/utils/tron-wallet';
import FormActionModal from './components/FormActionModal.vue';
import QueryTableSection from './components/QueryTableSection.vue';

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

const tronLoading = reactive({
  read: false,
  write: false,
});

const query = reactive({
  keyword: '',
  status: '',
  page: 1,
  pageSize: 20,
});

function extractTupleValue(tuple: any, key: string, index: number) {
  if (!tuple) return '';
  if (tuple[key] !== undefined) return toText(tuple[key]);
  return toText(tuple[index]);
}

function ensureOwnerPermission() {
  if (!tronWalletState.walletAddress) throw new Error('请先连接 TronLink 钱包');
  if (!tronWalletState.ownerAddress) throw new Error('请先读取合约 owner');
  if (!tronWalletState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行此操作');
}

async function fetchMerchantRates() {
  tronLoading.read = true;
  try {
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const merchantAddress = ensureAddress(feeEditing.merchantWalletAddress, '商户钱包地址');
    const [paymentRate, withdrawRate] = await Promise.all([
      contract.getMerchantPaymentFeeRate(merchantAddress).call(),
      contract.getMerchantWithdrawFeeRate(merchantAddress).call(),
    ]);
    feeEditing.paymentEnabled = extractTupleValue(paymentRate, 'enabled', 0) === 'true';
    feeEditing.paymentConfigured = extractTupleValue(paymentRate, 'configuredRate', 1);
    feeEditing.paymentEffective = extractTupleValue(paymentRate, 'effectiveRate', 2);
    feeEditing.withdrawEnabled = extractTupleValue(withdrawRate, 'enabled', 0) === 'true';
    feeEditing.withdrawConfigured = extractTupleValue(withdrawRate, 'configuredRate', 1);
    feeEditing.withdrawEffective = extractTupleValue(withdrawRate, 'effectiveRate', 2);
  } catch (error: any) {
    message.error(error?.message || '查询商户费率失败');
  } finally {
    tronLoading.read = false;
  }
}

async function runOwnerAction(actionName: string, runner: () => Promise<any>) {
  tronLoading.write = true;
  try {
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    ensureOwnerPermission();
    const txid = await runner();
    message.success(`${actionName} 已提交: ${toText(txid)}`);
    await fetchMerchantRates();
  } catch (error: any) {
    message.error(error?.message || `${actionName} 失败`);
  } finally {
    tronLoading.write = false;
  }
}

function setMerchantPaymentFeeRate() {
  runOwnerAction('设置商户支付费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const merchantAddress = ensureAddress(feeEditing.merchantWalletAddress, '商户钱包地址');
    return contract
      .setMerchantPaymentFeeRate(merchantAddress, Number(feeEditing.merchantPaymentFeeRate || 0))
      .send();
  });
}

function clearMerchantPaymentFeeRate() {
  runOwnerAction('清除商户支付费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const merchantAddress = ensureAddress(feeEditing.merchantWalletAddress, '商户钱包地址');
    return contract.clearMerchantPaymentFeeRate(merchantAddress).send();
  });
}

function setMerchantWithdrawFeeRate() {
  runOwnerAction('设置商户提现费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const merchantAddress = ensureAddress(feeEditing.merchantWalletAddress, '商户钱包地址');
    return contract
      .setMerchantWithdrawFeeRate(merchantAddress, Number(feeEditing.merchantWithdrawFeeRate || 0))
      .send();
  });
}

function clearMerchantWithdrawFeeRate() {
  runOwnerAction('清除商户提现费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const merchantAddress = ensureAddress(feeEditing.merchantWalletAddress, '商户钱包地址');
    return contract.clearMerchantWithdrawFeeRate(merchantAddress).send();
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

function openFeeModal(record: any) {
  feeEditing.merchantId = String(record?.merchantId || '');
  feeEditing.merchantWalletAddress = String(record?.walletAddress || '');
  feeEditing.merchantPaymentFeeRate = 15;
  feeEditing.merchantWithdrawFeeRate = 15;
  feeEditing.paymentEnabled = false;
  feeEditing.paymentConfigured = '-';
  feeEditing.paymentEffective = '-';
  feeEditing.withdrawEnabled = false;
  feeEditing.withdrawConfigured = '-';
  feeEditing.withdrawEffective = '-';
  feeModalOpen.value = true;
  fetchMerchantRates();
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
  { title: '钱包地址', dataIndex: 'walletAddress', ellipsis: true },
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

onMounted(async () => {
  await hydrateTronWalletState();
  await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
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
          <a-tag color="blue">合约: {{ toDisplayAddress(tronWalletState.contractAddress) || '-' }}</a-tag>
          <a-tag :color="tronWalletState.isOwner ? 'green' : 'orange'">
            {{ tronWalletState.isOwner ? '当前钱包是 owner' : '当前钱包不是 owner' }}
          </a-tag>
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
        :scroll="{ x: 1300 }"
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
            <span class="mono">{{ merchantDetail.walletAddress || '-' }}</span>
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
      :width="860"
      title="商户费率设置（链上）"
      ok-text="关闭"
      @submit="() => { feeModalOpen = false; }"
    >
      <a-form layout="vertical">
        <a-form-item label="商户ID">
          <a-input :value="feeEditing.merchantId" disabled />
        </a-form-item>
        <a-form-item label="商户钱包地址">
          <a-input v-model:value="feeEditing.merchantWalletAddress" />
        </a-form-item>
        <a-space wrap style="margin-bottom: 12px">
          <a-button :loading="tronLoading.read" @click="fetchMerchantRates">查询当前费率</a-button>
          <a-tag color="blue">支付生效: {{ feeEditing.paymentEffective }}</a-tag>
          <a-tag color="purple">提现生效: {{ feeEditing.withdrawEffective }}</a-tag>
        </a-space>

        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="商户支付费率(bps)">
              <a-input-number v-model:value="feeEditing.merchantPaymentFeeRate" :min="0" :max="9500" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="12" class="form-action-end">
            <a-space>
              <a-button type="primary" :loading="tronLoading.write" @click="setMerchantPaymentFeeRate">设置支付费率</a-button>
              <a-button :loading="tronLoading.write" @click="clearMerchantPaymentFeeRate">清除</a-button>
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
              <a-button type="primary" :loading="tronLoading.write" @click="setMerchantWithdrawFeeRate">设置提现费率</a-button>
              <a-button :loading="tronLoading.write" @click="clearMerchantWithdrawFeeRate">清除</a-button>
            </a-space>
          </a-col>
        </a-row>
      </a-form>
    </FormActionModal>
  </div>
</template>
