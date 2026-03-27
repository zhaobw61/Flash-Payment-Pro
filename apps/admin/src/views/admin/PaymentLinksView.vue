<script setup lang="ts">
import { computed, h, onMounted, reactive, ref, watch } from 'vue';
import { Tag, message } from 'ant-design-vue';

import { adminApi } from '#/api';
import JsonDetailModal from './components/JsonDetailModal.vue';
import QueryTableSection from './components/QueryTableSection.vue';

const props = defineProps({
  embedded: {
    type: Boolean,
    default: false,
  },
  modePreset: {
    type: String,
    default: '',
  },
});

const loading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);

const query = reactive({
  merchantId: '',
  projectId: '',
  keyword: '',
  status: '',
  page: 1,
  pageSize: 20,
});
const buyerWebBase = String(import.meta.env.VITE_PUBLIC_WEB_BASE_URL || '').trim().replace(/\/+$/, '');

function resolveBuyerUrl(url = '') {
  const raw = String(url || '').trim();
  if (!raw) return '';
  if (/^https?:\/\//i.test(raw)) return raw;
  if (!buyerWebBase) return raw;
  if (raw.startsWith('/')) return `${buyerWebBase}${raw}`;
  return `${buyerWebBase}/${raw}`;
}

const columns = [
  { title: '收款码ID', dataIndex: 'paymentLinkId', width: 200 },
  { title: '名称', dataIndex: 'name', width: 180 },
  { title: '商户ID', dataIndex: ['merchant', 'merchantId'], width: 180 },
  { title: '项目ID', dataIndex: 'projectId', width: 180 },
  {
    title: '模式',
    dataIndex: 'mode',
    width: 120,
    customRender: ({ text }: any) =>
      h(Tag, { color: String(text || '').toLowerCase() === 'flexible' ? 'gold' : 'blue' }, () =>
        String(text || '').toLowerCase() === 'flexible' ? '动态费用' : '固定费用',
      ),
  },
  { title: '金额', dataIndex: 'amount', width: 90 },
  { title: '代币', dataIndex: 'token', width: 100, customRender: ({ text }: any) => text || 'TRX' },
  {
    title: '状态',
    dataIndex: 'status',
    width: 100,
    customRender: ({ text }: any) => h(Tag, { color: text === 'active' ? 'green' : 'red' }, () => text),
  },
  { title: '固定链接', dataIndex: 'checkoutUrl', ellipsis: true },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'action',
    width: 140,
  },
];

const forcedMode = computed(() => {
  const normalized = String(props.modePreset || '').trim().toLowerCase();
  if (normalized === 'flexible') return 'flexible';
  if (normalized === 'fixed') return 'fixed';
  return '';
});
const tableTitle = computed(() => {
  if (forcedMode.value === 'fixed') return '固定费用链接';
  if (forcedMode.value === 'flexible') return '动态费用链接';
  return '收款码管理';
});
const visibleColumns = computed(() =>
  forcedMode.value ? columns.filter((column: any) => column.dataIndex !== 'mode') : columns,
);

function viewDetail(record: any) {
  currentDetail.value = buildPaymentLinkDetail(record);
  detailOpen.value = true;
}

function buildPaymentLinkDetail(record: any = {}) {
  const paymentLinkId = String(record.paymentLinkId || '').trim();
  const checkoutRaw = String(record.checkoutUrl || '').trim() || (paymentLinkId ? `/fixed-pay/${paymentLinkId}` : '-');
  const paymentRaw = String(record.paymentUrl || '').trim() || checkoutRaw;
  const checkoutUrl = resolveBuyerUrl(checkoutRaw) || checkoutRaw;
  const paymentUrl = resolveBuyerUrl(paymentRaw) || paymentRaw;
  return {
    paymentLinkId: paymentLinkId || '-',
    merchantId: record.merchantId || record?.merchant?.merchantId || '-',
    projectId: record.projectId || '-',
    name: record.name || '-',
    mode: record.mode || 'fixed',
    chain: record.chain || '-',
    network: record.network || '-',
    status: record.status || '-',
    amount: record.amount || '-',
    amountSun: record.amountSun || '-',
    token: record.token || 'TRX',
    tokenAddress: !record.token || String(record.token).toUpperCase() === 'TRX' ? '-' : (record.tokenAddress || '-'),
    tokenDecimals: record.tokenDecimals ?? '-',
    checkoutUrl,
    paymentUrl,
    redirect: record.redirect || '-',
    recipient: record.recipient || '-',
    brand: record.brand || '-',
    lang: record.lang || '-',
    inWallet: typeof record.inWallet === 'boolean' ? String(record.inWallet) : '-',
    createdAt: record.createdAt || '-',
    updatedAt: record.updatedAt || '-',
  };
}

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listPaymentLinks({
      ...query,
      mode: forcedMode.value || undefined,
    });
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

async function enableLink(record: any) {
  if (!record?.paymentLinkId || record?.status === 'active') return;
  await adminApi.enablePaymentLink(record.paymentLinkId);
  message.success('收款码已启用');
  await fetchList();
}

async function disableLink(record: any) {
  if (!record?.paymentLinkId || record?.status === 'disabled') return;
  await adminApi.disablePaymentLink(record.paymentLinkId);
  message.success('收款码已禁用');
  await fetchList();
}

function resetQuery() {
  query.merchantId = '';
  query.projectId = '';
  query.keyword = '';
  query.status = '';
  query.page = 1;
  fetchList();
}

onMounted(fetchList);

watch(
  () => forcedMode.value,
  () => {
    query.page = 1;
    fetchList();
  },
);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection :title="tableTitle">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.merchantId" placeholder="商户ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.projectId" placeholder="项目ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.keyword" placeholder="收款码ID/名称/链接" allow-clear style="width: 240px" />
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 120px">
            <a-select-option value="active">active</a-select-option>
            <a-select-option value="disabled">disabled</a-select-option>
          </a-select>
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="resetQuery">重置</a-button>
        </a-space>
      </template>

      <a-table
        :columns="visibleColumns"
        :data-source="items"
        :loading="loading"
        row-key="paymentLinkId"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1400 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'action'">
            <a-dropdown trigger="click">
              <a-button size="small">操作</a-button>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="detail" @click="viewDetail(record)">详情</a-menu-item>
                  <a-menu-item key="enable" :disabled="record.status === 'active'" @click="enableLink(record)">启用</a-menu-item>
                  <a-menu-item key="disable" :disabled="record.status === 'disabled'" @click="disableLink(record)">禁用</a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="收款码详情" :value="currentDetail" />
  </div>
</template>
