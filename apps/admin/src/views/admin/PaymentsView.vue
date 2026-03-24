<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import AddressToggleValue from './components/AddressToggleValue.vue';
import CopyTextValue from './components/CopyTextValue.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const tokenOptions = ref<any[]>([]);
const chainOptions = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);
const query = reactive({
  merchantId: '',
  projectId: '',
  txHash: '',
  token: '',
  payer: '',
  merchantOrderNo: '',
  status: '',
  chain: '',
  network: '',
  dateRange: [],
  page: 1,
  pageSize: 20,
});

function dateText(input: any) {
  if (input && typeof input?.format === 'function') return input.format('YYYY-MM-DD');
  return undefined;
}

const columns = [
  { title: '支付ID', dataIndex: 'paymentId', width: 180 },
  { title: '订单ID', dataIndex: 'orderId', width: 180 },
  { title: '商户订单号', dataIndex: 'merchantOrderNo', width: 200 },
  { title: '商户ID', dataIndex: 'merchantId', width: 160 },
  { title: '项目ID', dataIndex: 'projectId', width: 180 },
  { title: '链', dataIndex: 'chain', width: 90 },
  { title: '网络', dataIndex: 'network', width: 110 },
  { title: '付款地址', dataIndex: 'payer', width: 220 },
  { title: '币种', dataIndex: 'token', width: 120 },
  { title: '金额', dataIndex: 'amount', width: 170 },
  { title: '手续费', dataIndex: 'fee', width: 170 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '交易哈希', dataIndex: 'txHash', ellipsis: true },
  { title: '确认时间', dataIndex: 'confirmedAt', width: 180 },
  { title: '操作', key: 'actions', width: 110, fixed: 'right' },
];

function formatUnits(raw: any, decimals: number) {
  const text = String(raw ?? '').trim();
  if (!/^\d+$/.test(text)) return text || '-';
  const unit = Math.max(0, Number(decimals ?? 6));
  if (unit === 0) return text;
  const digits = text.padStart(unit + 1, '0');
  const intPart = digits.slice(0, -unit).replace(/^0+(?=\d)/, '');
  const fracPart = digits.slice(-unit).replace(/0+$/, '');
  return fracPart ? `${intPart}.${fracPart}` : intPart;
}

const nativeToken = computed(() => tokenOptions.value.find((item) => item.isNative) || null);
const tokenByCode = computed(() => {
  const map = new Map<string, any>();
  tokenOptions.value.forEach((item) => {
    map.set(String(item.code || '').toUpperCase(), item);
  });
  return map;
});
const tokenByAddress = computed(() => {
  const map = new Map<string, any>();
  tokenOptions.value.forEach((item) => {
    const address = String(item.contractAddress || '').trim().toLowerCase();
    if (address) map.set(address, item);
  });
  return map;
});
const chainList = computed(() => [...new Set((chainOptions.value || []).map((item) => String(item.chain || '').trim()).filter(Boolean))]);
const networkList = computed(() => {
  const chain = String(query.chain || '').trim();
  const items = chainOptions.value || [];
  const filtered = chain ? items.filter((item) => String(item.chain || '').trim() === chain) : items;
  return [...new Set(filtered.map((item) => String(item.network || '').trim()).filter(Boolean))];
});

function inferToken(record: any = {}) {
  const raw = String(record?.token || '').trim();
  const upper = raw.toUpperCase();
  const lower = raw.toLowerCase();
  if (
    !raw
    || upper === 'TRX'
    || lower === '0x0000000000000000000000000000000000000000'
    || lower === '410000000000000000000000000000000000000000'
  ) {
    return tokenByCode.value.get('TRX') || nativeToken.value || { code: 'TRX', decimals: 6 };
  }
  const byCode = tokenByCode.value.get(upper);
  if (byCode) return byCode;
  const byAddress = tokenByAddress.value.get(raw.toLowerCase());
  if (byAddress) return byAddress;
  return {
    code: raw.length > 16 ? `${raw.slice(0, 6)}...${raw.slice(-4)}` : raw,
    decimals: 6,
  };
}

function formatTokenAmount(record: any, field: 'amount' | 'fee') {
  const token = inferToken(record);
  const value = String(record?.[field] ?? '').trim();
  if (!value) return '-';
  return `${formatUnits(value, Number(token?.decimals || 6))} ${token.code}`;
}

async function loadTokenOptions() {
  const resp = await adminApi.listTokenOptions({
    includeInactive: true,
    chain: query.chain || undefined,
    network: query.network || undefined,
  });
  tokenOptions.value = resp?.items || [];
}

async function loadChainOptions() {
  const resp = await adminApi.listChainNetworks({ includeInactive: true });
  chainOptions.value = resp?.items || [];
}

async function fetchList() {
  loading.value = true;
  try {
    const [dateFromRaw, dateToRaw] = query.dateRange || [];
    const pageData = await adminApi.listPayments({
      ...query,
      dateFrom: dateText(dateFromRaw),
      dateTo: dateText(dateToRaw),
    });
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

function openDetail(record: any) {
  currentDetail.value = buildPaymentDetail(record);
  detailOpen.value = true;
}

function buildPaymentDetail(record: any = {}) {
  const tokenMeta = inferToken(record);
  const tokenCode = String(tokenMeta?.code || record?.token || '-');
  const amount = String(record?.amount ?? '').trim();
  const fee = String(record?.fee ?? '').trim();
  return {
    paymentId: record.paymentId || '-',
    orderId: record.orderId || '-',
    merchantOrderNo: record.merchantOrderNo || '-',
    merchantId: record.merchantId || record?.merchant?.merchantId || '-',
    projectId: record.projectId || '-',
    chain: record.chain || '-',
    network: record.network || '-',
    txHash: record.txHash || '-',
    token: tokenCode,
    tokenAddress: tokenCode === 'TRX' ? '-' : (record.tokenAddress || '-'),
    tokenDecimals: record.tokenDecimals ?? tokenMeta?.decimals ?? '-',
    amount: amount ? `${formatUnits(amount, Number(tokenMeta?.decimals || 6))} ${tokenCode}` : '-',
    amountSun: amount || '-',
    fee: fee ? `${formatUnits(fee, Number(tokenMeta?.decimals || 6))} ${tokenCode}` : '-',
    feeSun: fee || '-',
    payer: record.payer || '-',
    recipient: record.recipient || '-',
    status: record.status || '-',
    blockNumber: record.blockNumber ?? '-',
    confirmations: record.confirmations ?? '-',
    createdAt: record.createdAt || '-',
    confirmedAt: record.confirmedAt || '-',
    updatedAt: record.updatedAt || '-',
  };
}

onMounted(async () => {
  await loadChainOptions();
  await loadTokenOptions();
  await fetchList();
});
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="支付记录">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.merchantId" placeholder="商户ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.projectId" placeholder="项目ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.txHash" placeholder="交易哈希" allow-clear style="width: 280px" />
          <a-input v-model:value="query.merchantOrderNo" placeholder="商户订单号" allow-clear style="width: 220px" />
          <a-input v-model:value="query.payer" placeholder="付款地址" allow-clear style="width: 220px" />
          <a-input v-model:value="query.token" placeholder="币种" allow-clear style="width: 120px" />
          <a-select v-model:value="query.chain" placeholder="链" allow-clear style="width: 140px" @change="() => { query.network = ''; loadTokenOptions(); }">
            <a-select-option v-for="chain in chainList" :key="chain" :value="chain">{{ chain }}</a-select-option>
          </a-select>
          <a-select v-model:value="query.network" placeholder="网络" allow-clear style="width: 160px" @change="loadTokenOptions">
            <a-select-option v-for="network in networkList" :key="network" :value="network">{{ network }}</a-select-option>
          </a-select>
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 140px">
            <a-select-option value="confirmed">confirmed</a-select-option>
          </a-select>
          <a-range-picker v-model:value="query.dateRange" style="width: 280px" />
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="() => { query.merchantId = ''; query.projectId = ''; query.txHash = ''; query.token = ''; query.payer = ''; query.merchantOrderNo = ''; query.status = ''; query.chain = ''; query.network = ''; query.dateRange = []; query.page = 1; loadTokenOptions(); fetchList(); }">重置</a-button>
        </a-space>
      </template>
      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="paymentId"
        :custom-row="(record:any) => ({ onDblclick: () => openDetail(record) })"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1880 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'payer'">
            <AddressToggleValue :value="record.payer || ''" short />
          </template>
          <template v-else-if="['paymentId', 'orderId', 'merchantOrderNo', 'merchantId', 'projectId', 'txHash'].includes(String(column.dataIndex || ''))">
            <CopyTextValue :value="record[column.dataIndex]" :short="String(column.dataIndex) !== 'merchantOrderNo'" />
          </template>
          <template v-else-if="column.dataIndex === 'chain'">
            <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'network'">
            <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'token'">
            {{ inferToken(record).code }}
          </template>
          <template v-else-if="column.dataIndex === 'amount'">
            {{ formatTokenAmount(record, 'amount') }}
          </template>
          <template v-else-if="column.dataIndex === 'fee'">
            {{ formatTokenAmount(record, 'fee') }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button size="small" @click="openDetail(record)">详情</a-button>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="支付详情" :value="currentDetail" />
  </div>
</template>
