<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import CopyTextValue from './components/CopyTextValue.vue';
import AddressToggleValue from './components/AddressToggleValue.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const chainOptions = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);
const query = reactive({
  merchantId: '',
  projectId: '',
  token: '',
  status: '',
  source: '',
  txid: '',
  toAddress: '',
  chain: '',
  network: '',
  dateRange: [],
  page: 1,
  pageSize: 20,
});

const chainList = computed(() => [...new Set((chainOptions.value || []).map((item) => String(item.chain || '').trim()).filter(Boolean))]);
const networkList = computed(() => {
  const chain = String(query.chain || '').trim();
  const items = chainOptions.value || [];
  const filtered = chain ? items.filter((item) => String(item.chain || '').trim() === chain) : items;
  return [...new Set(filtered.map((item) => String(item.network || '').trim()).filter(Boolean))];
});

function dateText(input: any) {
  if (input && typeof input?.format === 'function') return input.format('YYYY-MM-DD');
  return undefined;
}

const columns = [
  { title: '提现ID', dataIndex: 'withdrawalId', width: 170 },
  { title: '商户ID', dataIndex: 'merchantId', width: 170 },
  { title: '项目ID', dataIndex: 'projectId', width: 170 },
  { title: '链', dataIndex: 'chain', width: 90 },
  { title: '网络', dataIndex: 'network', width: 110 },
  { title: '代币', dataIndex: 'token', width: 90 },
  { title: '金额', dataIndex: 'amount', width: 110 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '来源', dataIndex: 'source', width: 100 },
  { title: '到账地址', dataIndex: 'toAddress', width: 240 },
  { title: '交易哈希', dataIndex: 'txid', ellipsis: true },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  { title: '操作', key: 'actions', width: 110, fixed: 'right' },
];

async function fetchList() {
  loading.value = true;
  try {
    const [dateFromRaw, dateToRaw] = query.dateRange || [];
    const pageData = await adminApi.listWithdrawals({
      ...query,
      dateFrom: dateText(dateFromRaw),
      dateTo: dateText(dateToRaw),
    });
    items.value = (pageData.items || []).filter((item: any) => item && typeof item === 'object');
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

async function loadChainOptions() {
  const resp = await adminApi.listChainNetworks({ includeInactive: true });
  chainOptions.value = resp?.items || [];
}

function openDetail(record: any) {
  currentDetail.value = buildWithdrawalDetail(record);
  detailOpen.value = true;
}

function buildWithdrawalDetail(record: any = {}) {
  const tokenCode = String(record.token || '').trim().toUpperCase() || '-';
  return {
    withdrawalId: record.withdrawalId || '-',
    merchantId: record.merchantId || record?.merchant?.merchantId || '-',
    projectId: record.projectId || '-',
    chain: record.chain || '-',
    network: record.network || '-',
    token: tokenCode,
    tokenAddress: tokenCode === 'TRX' ? '-' : (record.tokenAddress || '-'),
    tokenDecimals: record.tokenDecimals ?? '-',
    amount: record.amount || '-',
    amountSun: record.amountSun || '-',
    fee: record.fee || '-',
    feeSun: record.feeSun || '-',
    netAmount: record.netAmount || '-',
    netAmountSun: record.netAmountSun || '-',
    status: record.status || '-',
    source: record.source || '-',
    txid: record.txid || '-',
    toAddress: record.toAddress || '-',
    walletAddress: record.walletAddress || '-',
    contractAddress: record.contractAddress || '-',
    eventKey: record.eventKey || '-',
    errorMessage: record.errorMessage || '-',
    createdAt: record.createdAt || '-',
    updatedAt: record.updatedAt || '-',
    finishedAt: record.finishedAt || '-',
    confirmedAt: record.confirmedAt || '-',
  };
}

onMounted(async () => {
  await loadChainOptions();
  await fetchList();
});
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="提现记录">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.merchantId" placeholder="商户ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.projectId" placeholder="项目ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.token" placeholder="代币代码" allow-clear style="width: 160px" />
          <a-input v-model:value="query.txid" placeholder="交易哈希" allow-clear style="width: 220px" />
          <a-input v-model:value="query.toAddress" placeholder="到账地址" allow-clear style="width: 220px" />
          <a-select v-model:value="query.chain" placeholder="链" allow-clear style="width: 140px" @change="() => { query.network = ''; }">
            <a-select-option v-for="chain in chainList" :key="chain" :value="chain">{{ chain }}</a-select-option>
          </a-select>
          <a-select v-model:value="query.network" placeholder="网络" allow-clear style="width: 160px">
            <a-select-option v-for="network in networkList" :key="network" :value="network">{{ network }}</a-select-option>
          </a-select>
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 140px">
            <a-select-option value="confirmed">confirmed</a-select-option>
            <a-select-option value="failed">failed</a-select-option>
          </a-select>
          <a-select v-model:value="query.source" placeholder="来源" allow-clear style="width: 150px">
            <a-select-option value="api">api</a-select-option>
            <a-select-option value="scanner">scanner</a-select-option>
            <a-select-option value="admin_console">admin_console</a-select-option>
          </a-select>
          <a-range-picker v-model:value="query.dateRange" style="width: 280px" />
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="() => { query.merchantId = ''; query.projectId = ''; query.token = ''; query.status = ''; query.source = ''; query.txid = ''; query.toAddress = ''; query.chain = ''; query.network = ''; query.dateRange = []; query.page = 1; fetchList(); }">重置</a-button>
        </a-space>
      </template>
      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        :row-key="(record:any) => record.withdrawalId || record.eventKey || record.txid || record._id"
        :custom-row="(record:any) => ({ onDblclick: () => openDetail(record) })"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1740 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="['withdrawalId', 'merchantId', 'projectId', 'txid'].includes(String(column.dataIndex || ''))">
            <CopyTextValue :value="record[column.dataIndex]" />
          </template>
          <template v-else-if="column.dataIndex === 'chain'">
            <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'network'">
            <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'toAddress'">
            <AddressToggleValue :value="record.toAddress || ''" short />
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button size="small" @click="openDetail(record)">详情</a-button>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="提现详情" :value="currentDetail" />
  </div>
</template>
