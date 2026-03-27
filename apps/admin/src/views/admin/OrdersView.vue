<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import CopyTextValue from './components/CopyTextValue.vue';

const props = defineProps({
  embedded: {
    type: Boolean,
    default: false,
  },
});

const loading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);
const query = reactive({
  merchantId: '',
  merchantOrderNo: '',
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
  { title: '订单ID', dataIndex: 'orderId', width: 180 },
  { title: '商户ID', dataIndex: 'merchantId', width: 160 },
  { title: '项目ID', dataIndex: 'projectId', width: 180 },
  { title: '商户单号', dataIndex: 'merchantOrderNo', width: 180 },
  { title: '链', dataIndex: 'chain', width: 90 },
  { title: '网络', dataIndex: 'network', width: 110 },
  { title: '金额', dataIndex: 'amount', width: 100 },
  { title: '代币', dataIndex: 'token', width: 90 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  { title: '操作', key: 'actions', width: 110, fixed: 'right' },
];
const tableTitle = computed(() => (props.embedded ? '一次性付款码列表' : '订单管理'));

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listOrders(query);
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

function inferOrderPaymentUrl(record: any = {}) {
  const explicit = String(record?.paymentUrl || '').trim();
  if (explicit) return resolveBuyerUrl(explicit);
  const serialNo = String(record?.merchantOrderNo || '').trim();
  const fixedMatch = serialNo.match(/^FL-(plink_[A-Za-z0-9]+)-\d+-\d+$/);
  if (fixedMatch?.[1]) return resolveBuyerUrl(`/fixed-pay/${fixedMatch[1]}`);
  return '-';
}

function buildOrderDetail(record: any = {}) {
  return {
    orderId: record.orderId || '-',
    merchantId: record.merchantId || record?.merchant?.merchantId || '-',
    projectId: record.projectId || '-',
    merchantOrderNo: record.merchantOrderNo || '-',
    chain: record.chain || '-',
    network: record.network || '-',
    token: record.token || '-',
    tokenAddress: record.token === 'TRX' ? '-' : (record.tokenAddress || '-'),
    tokenDecimals: record.tokenDecimals ?? '-',
    displayAmount: record.displayAmount || '-',
    amount: record.amount || '-',
    amountSun: record.amountSun || '-',
    paymentUrl: inferOrderPaymentUrl(record),
    redirect: record.redirect || '-',
    status: record.status || '-',
    expiredAt: record.expiredAt || '-',
    createdAt: record.createdAt || '-',
    updatedAt: record.updatedAt || '-',
    confirmedAt: record.confirmedAt || '-',
  };
}

function openDetail(record: any) {
  currentDetail.value = buildOrderDetail(record);
  detailOpen.value = true;
}

onMounted(fetchList);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection :title="tableTitle">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.merchantId" placeholder="商户ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.merchantOrderNo" placeholder="商户订单号" allow-clear style="width: 240px" />
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 140px">
            <a-select-option value="pending">pending</a-select-option>
            <a-select-option value="confirmed">confirmed</a-select-option>
          </a-select>
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="() => { query.merchantId = ''; query.merchantOrderNo = ''; query.status = ''; query.page = 1; fetchList(); }">重置</a-button>
        </a-space>
      </template>
      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="orderId"
        :custom-row="(record:any) => ({ onDblclick: () => openDetail(record) })"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1500 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="['orderId', 'merchantId', 'projectId', 'merchantOrderNo'].includes(String(column.dataIndex || ''))">
            <CopyTextValue :value="record[column.dataIndex]" :short="String(column.dataIndex) !== 'merchantOrderNo'" />
          </template>
          <template v-else-if="column.dataIndex === 'chain'">
            <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'network'">
            <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button size="small" @click="openDetail(record)">详情</a-button>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="订单详情" :value="currentDetail" />
  </div>
</template>
