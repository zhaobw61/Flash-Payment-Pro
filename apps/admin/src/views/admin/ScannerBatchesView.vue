<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';

import { adminApi } from '#/api';

import AddressToggleValue from './components/AddressToggleValue.vue';
import CopyTextValue from './components/CopyTextValue.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import QueryTableSection from './components/QueryTableSection.vue';
import StatCard from './components/StatCard.vue';

const loading = ref(false);
const runtimeLoading = ref(false);
const chainLoading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const runtimeItems = ref<any[]>([]);
const chainOptions = ref<any[]>([]);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);

const runtimeQuery = reactive({
  family: '',
  chain: '',
  network: '',
});

const query = reactive({
  chain: '',
  network: '',
  contractAddress: '',
  recordType: '',
  status: '',
  page: 1,
  pageSize: 30,
});

const runtimeColumns = [
  { title: '运行状态', dataIndex: 'runtimeStatus', width: 120 },
  { title: '链族', dataIndex: 'family', width: 100 },
  { title: '链 / 网络', key: 'chainScope', width: 150 },
  { title: '合约类型', dataIndex: 'contractType', width: 140 },
  { title: '任务 ID', dataIndex: 'taskId', width: 280 },
  { title: '合约地址', dataIndex: 'contractAddress', width: 240 },
  { title: '最新扫描区块', dataIndex: 'lastScannedBlock', width: 120 },
  { title: '累计事件数', dataIndex: 'scannedEvents', width: 120 },
  { title: '连续失败', dataIndex: 'consecutiveFailures', width: 100 },
  { title: '下次执行', dataIndex: 'nextRunAt', width: 180 },
  { title: '最近结束', dataIndex: 'lastTickEndedAt', width: 180 },
  { title: '最新错误', dataIndex: 'latestError', width: 260 },
  { title: '操作', key: 'actions', width: 110, fixed: 'right' },
];

const columns = [
  { title: '链 / 网络', key: 'chainScope', width: 140 },
  { title: '类型', dataIndex: 'recordType', width: 100 },
  { title: '动作', dataIndex: 'lifecycleAction', width: 100 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '合约地址', dataIndex: 'contractAddress', width: 240 },
  { title: '区块范围', key: 'range', width: 180, customRender: ({ record }: any) => `${record.fromBlock} ~ ${record.toBlock}` },
  { title: '业务命中', dataIndex: 'businessMatched', width: 100 },
  { title: '支付入账', dataIndex: 'paymentsInserted', width: 100 },
  { title: '提现记录', dataIndex: 'withdrawalsRecorded', width: 100 },
  { title: '结束时间', dataIndex: 'endedAt', width: 180 },
  { title: '操作', key: 'actions', width: 110, fixed: 'right' },
];

const networkOptions = computed(() => {
  const chain = String(runtimeQuery.chain || query.chain || '').trim();
  const items = chainOptions.value || [];
  if (!chain) return items;
  return items.filter((item) => String(item.chain || '').trim() === chain);
});

const runtimeFilteredItems = computed(() => {
  return (runtimeItems.value || []).filter((item) => {
    if (runtimeQuery.family && String(item.family || '') !== runtimeQuery.family) return false;
    if (runtimeQuery.chain && String(item.chain || '') !== runtimeQuery.chain) return false;
    if (runtimeQuery.network && String(item.network || '') !== runtimeQuery.network) return false;
    return true;
  });
});

const runtimeSummary = computed(() => {
  const list = runtimeFilteredItems.value || [];
  const runningCount = list.filter((item) => Boolean(item.running)).length;
  const warningCount = list.filter((item) => Number(item.consecutiveFailures || 0) > 0 || String(item.latestError || '').trim()).length;
  const totalScannedEvents = list.reduce((sum, item) => sum + Number(item.scannedEvents || 0), 0);
  const latestBlock = list.reduce((max, item) => Math.max(max, Number(item.lastScannedBlock || 0)), 0);
  return {
    totalTasks: list.length,
    runningCount,
    warningCount,
    totalScannedEvents,
    latestBlock: latestBlock || '-',
  };
});

function formatDateTime(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return '-';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function runtimeTone(record: any) {
  if (!record?.running) return 'warn';
  if (Number(record?.consecutiveFailures || 0) > 0 || String(record?.latestError || '').trim()) return 'danger';
  return 'success';
}

function runtimeStatusText(record: any) {
  if (!record?.running) return 'idle';
  if (Number(record?.consecutiveFailures || 0) > 0 || String(record?.latestError || '').trim()) return 'warn';
  return 'running';
}

function openDetail(record: any) {
  currentDetail.value = buildScannerDetail(record);
  detailOpen.value = true;
}

function buildScannerDetail(record: any = {}) {
  return {
    taskId: record.taskId || '-',
    recordType: record.recordType || '-',
    lifecycleAction: record.lifecycleAction || '-',
    runtimeStatus: runtimeStatusText(record),
    running: typeof record.running === 'boolean' ? String(record.running) : '-',
    family: record.family || '-',
    chain: record.chain || '-',
    network: record.network || '-',
    contractType: record.contractType || '-',
    contractAddress: record.contractAddress || '-',
    fromBlock: record.fromBlock ?? '-',
    toBlock: record.toBlock ?? '-',
    latestConfirmedBlock: record.latestConfirmedBlock ?? '-',
    lastScannedBlock: record.lastScannedBlock ?? '-',
    scannedEvents: record.scannedEvents ?? '-',
    businessMatched: record.businessMatched ?? '-',
    paymentsInserted: record.paymentsInserted ?? '-',
    withdrawalsRecorded: record.withdrawalsRecorded ?? '-',
    consecutiveFailures: record.consecutiveFailures ?? '-',
    latestError: record.latestError || '-',
    nextRunAt: formatDateTime(record.nextRunAt || ''),
    startedAt: formatDateTime(record.startedAt || ''),
    endedAt: formatDateTime(record.endedAt || ''),
    lastTickStartedAt: formatDateTime(record.lastTickStartedAt || ''),
    lastTickEndedAt: formatDateTime(record.lastTickEndedAt || ''),
    durationMs: record.durationMs ?? '-',
    rawEvent: record,
  };
}

function resetRuntimeQuery() {
  runtimeQuery.family = '';
  runtimeQuery.chain = '';
  runtimeQuery.network = '';
}

function resetBatchQuery() {
  query.chain = '';
  query.network = '';
  query.contractAddress = '';
  query.recordType = '';
  query.status = '';
  query.page = 1;
}

async function fetchChainOptions() {
  chainLoading.value = true;
  try {
    const data = await adminApi.listChainNetworks({ includeInactive: true });
    chainOptions.value = data?.items || [];
  } finally {
    chainLoading.value = false;
  }
}

async function fetchRuntime() {
  runtimeLoading.value = true;
  try {
    const data = await adminApi.getScannerRuntime();
    runtimeItems.value = data?.items || [];
  } finally {
    runtimeLoading.value = false;
  }
}

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listScannerBatches(query);
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

async function refreshAll() {
  await Promise.all([fetchChainOptions(), fetchRuntime(), fetchList()]);
}

onMounted(refreshAll);
</script>

<template>
  <div class="merchant-page">
    <a-card title="扫描运行态" :bordered="false" class="mb-4">
      <a-space direction="vertical" style="width: 100%" :size="16">
        <a-row :gutter="[16, 16]">
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <StatCard title="任务总数" :value="runtimeSummary.totalTasks" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <StatCard title="运行中" :value="runtimeSummary.runningCount" tone="success" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <StatCard title="异常任务" :value="runtimeSummary.warningCount" :tone="runtimeSummary.warningCount ? 'danger' : 'success'" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="6">
            <StatCard title="累计扫描事件" :value="runtimeSummary.totalScannedEvents" />
          </a-col>
        </a-row>

        <div class="qt-query-bar">
          <div class="qt-query-fields">
            <a-space wrap>
              <a-select v-model:value="runtimeQuery.family" placeholder="链族" allow-clear style="width: 140px">
                <a-select-option value="tron">tron</a-select-option>
                <a-select-option value="evm">evm</a-select-option>
              </a-select>
              <a-select
                v-model:value="runtimeQuery.chain"
                placeholder="链"
                allow-clear
                style="width: 140px"
                :loading="chainLoading"
                @change="() => { runtimeQuery.network = ''; }"
              >
                <a-select-option
                  v-for="item in chainOptions"
                  :key="`${item.chain}-${item.network}`"
                  :value="item.chain"
                >
                  {{ item.chain }}
                </a-select-option>
              </a-select>
              <a-select v-model:value="runtimeQuery.network" placeholder="网络" allow-clear style="width: 160px">
                <a-select-option
                  v-for="item in networkOptions"
                  :key="`${item.chain}-${item.network}`"
                  :value="item.network"
                >
                  {{ item.network }}
                </a-select-option>
              </a-select>
            </a-space>
          </div>
          <div class="qt-query-actions">
            <a-space>
              <a-button :loading="runtimeLoading" type="primary" @click="fetchRuntime">刷新运行态</a-button>
              <a-button @click="resetRuntimeQuery">重置</a-button>
            </a-space>
          </div>
        </div>

        <a-table
          :columns="runtimeColumns"
          :data-source="runtimeFilteredItems"
          :loading="runtimeLoading"
          row-key="taskId"
          :pagination="false"
          :custom-row="(record:any) => ({ onDblclick: () => openDetail(record) })"
          :scroll="{ x: 2120 }"
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.dataIndex === 'runtimeStatus'">
              <a-tag :color="runtimeTone(record) === 'success' ? 'green' : runtimeTone(record) === 'danger' ? 'red' : 'gold'">
                {{ runtimeStatusText(record) }}
              </a-tag>
            </template>
            <template v-else-if="column.key === 'chainScope'">
              {{ record.chain || '-' }} / {{ record.network || '-' }}
            </template>
            <template v-else-if="column.dataIndex === 'contractAddress'">
              <AddressToggleValue :value="record.contractAddress || ''" short />
            </template>
            <template v-else-if="column.dataIndex === 'taskId'">
              <CopyTextValue :value="record.taskId || ''" />
            </template>
            <template v-else-if="column.dataIndex === 'nextRunAt'">
              {{ formatDateTime(record.nextRunAt || '') }}
            </template>
            <template v-else-if="column.dataIndex === 'lastTickEndedAt'">
              {{ formatDateTime(record.lastTickEndedAt || '') }}
            </template>
            <template v-else-if="column.dataIndex === 'latestError'">
              <CopyTextValue :value="record.latestError || '-'" :short="true" />
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-button size="small" @click="openDetail(record)">详情</a-button>
            </template>
          </template>
        </a-table>
      </a-space>
    </a-card>

    <QueryTableSection title="扫块审计">
      <template #query>
        <a-space wrap>
          <a-select
            v-model:value="query.chain"
            placeholder="链"
            allow-clear
            style="width: 140px"
            :loading="chainLoading"
            @change="() => { query.network = ''; }"
          >
            <a-select-option
              v-for="item in chainOptions"
              :key="`${item.chain}-${item.network}`"
              :value="item.chain"
            >
              {{ item.chain }}
            </a-select-option>
          </a-select>
          <a-select v-model:value="query.network" placeholder="网络" allow-clear style="width: 160px">
            <a-select-option
              v-for="item in (query.chain ? chainOptions.filter((node:any) => node.chain === query.chain) : chainOptions)"
              :key="`${item.chain}-${item.network}`"
              :value="item.network"
            >
              {{ item.network }}
            </a-select-option>
          </a-select>
          <a-input v-model:value="query.contractAddress" placeholder="合约地址" allow-clear style="width: 260px" />
          <a-select v-model:value="query.recordType" placeholder="记录类型" allow-clear style="width: 140px">
            <a-select-option value="batch">batch</a-select-option>
            <a-select-option value="lifecycle">lifecycle</a-select-option>
          </a-select>
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 140px">
            <a-select-option value="success">success</a-select-option>
            <a-select-option value="failed">failed</a-select-option>
            <a-select-option value="info">info</a-select-option>
          </a-select>
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="() => { resetBatchQuery(); fetchList(); }">重置</a-button>
          <a-button :loading="runtimeLoading || loading || chainLoading" @click="refreshAll">刷新全部</a-button>
        </a-space>
      </template>
      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="_id"
        :custom-row="(record:any) => ({ onDblclick: () => openDetail(record) })"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1680 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'chainScope'">
            {{ record.chain || '-' }} / {{ record.network || '-' }}
          </template>
          <template v-else-if="column.dataIndex === 'contractAddress'">
            <AddressToggleValue :value="record.contractAddress || ''" short />
          </template>
          <template v-else-if="column.dataIndex === 'endedAt'">
            {{ formatDateTime(record.endedAt || '') }}
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button size="small" @click="openDetail(record)">详情</a-button>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="扫块详情" :value="currentDetail" show-raw />
  </div>
</template>
