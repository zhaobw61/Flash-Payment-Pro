<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { adminApi } from '#/api';
import StatCard from './components/StatCard.vue';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import CopyTextValue from './components/CopyTextValue.vue';
import AddressToggleValue from './components/AddressToggleValue.vue';

const loading = ref(false);
const statusLoading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);
const listenerStatus = ref<any>(null);
const query = reactive({
  contractAddress: '',
  recordType: '',
  status: '',
  page: 1,
  pageSize: 30,
});

const columns = [
  { title: '类型', dataIndex: 'recordType', width: 100 },
  { title: '动作', dataIndex: 'lifecycleAction', width: 100 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '合约地址', dataIndex: 'contractAddress', ellipsis: true },
  { title: '区块范围', key: 'range', width: 180, customRender: ({ record }: any) => `${record.fromBlock} ~ ${record.toBlock}` },
  { title: '业务命中', dataIndex: 'businessMatched', width: 100 },
  { title: '支付入账', dataIndex: 'paymentsInserted', width: 100 },
  { title: '提现记录', dataIndex: 'withdrawalsRecorded', width: 100 },
  { title: '结束时间', dataIndex: 'endedAt', width: 180 },
];

const statusTone = computed(() => {
  if (!listenerStatus.value?.running) return 'warn';
  if (listenerStatus.value?.consecutiveFailures > 0 || listenerStatus.value?.latestError) return 'danger';
  return 'success';
});

function formatDateTime(value: string) {
  const raw = String(value || '').trim();
  if (!raw) return '-';
  const date = new Date(raw);
  if (Number.isNaN(date.getTime())) return raw;
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}:${String(date.getSeconds()).padStart(2, '0')}`;
}

function formatDuration(value: any) {
  const duration = Number(value || 0);
  if (!Number.isFinite(duration) || duration <= 0) return '-';
  if (duration < 1000) return `${duration} ms`;
  return `${(duration / 1000).toFixed(duration >= 10_000 ? 0 : 1)} s`;
}

async function fetchStatus() {
  statusLoading.value = true;
  try {
    listenerStatus.value = await adminApi.getListenerStatus();
  } finally {
    statusLoading.value = false;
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

function openDetail(record: any) {
  currentDetail.value = record;
  detailOpen.value = true;
}

async function refreshAll() {
  await Promise.all([fetchStatus(), fetchList()]);
}

onMounted(refreshAll);
</script>

<template>
  <div class="merchant-page">
    <a-card title="监听状态" :bordered="false" class="mb-4">
      <a-space direction="vertical" style="width: 100%" :size="16">
        <a-row :gutter="[16, 16]">
          <a-col :xs="24" :sm="12" :md="8" :lg="4">
            <StatCard title="运行状态" :value="listenerStatus?.running ? '运行中' : '已停止'" :tone="statusTone" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="4">
            <StatCard title="最近调度间隔" :value="listenerStatus?.lastDelayMs ?? '-'" suffix="ms" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="4">
            <StatCard title="连续失败次数" :value="listenerStatus?.consecutiveFailures ?? 0" :tone="listenerStatus?.consecutiveFailures ? 'danger' : 'success'" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="4">
            <StatCard title="最近 Tick 耗时" :value="formatDuration(listenerStatus?.lastTickDurationMs)" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="4">
            <StatCard title="已扫描事件数" :value="listenerStatus?.scannedEvents ?? 0" />
          </a-col>
          <a-col :xs="24" :sm="12" :md="8" :lg="4">
            <StatCard title="最新扫描区块" :value="listenerStatus?.lastScannedBlock ?? '-'" />
          </a-col>
        </a-row>

        <a-descriptions :column="2" bordered size="small">
          <a-descriptions-item label="下一次计划执行">
            {{ formatDateTime(listenerStatus?.nextRunAt || '') }}
          </a-descriptions-item>
          <a-descriptions-item label="确认块数">
            {{ listenerStatus?.confirmations ?? '-' }}
          </a-descriptions-item>
          <a-descriptions-item label="最近开始时间">
            {{ formatDateTime(listenerStatus?.lastTickStartedAt || '') }}
          </a-descriptions-item>
          <a-descriptions-item label="最近结束时间">
            {{ formatDateTime(listenerStatus?.lastTickEndedAt || '') }}
          </a-descriptions-item>
          <a-descriptions-item label="合约地址">
            <AddressToggleValue :value="listenerStatus?.contractAddress || ''" />
          </a-descriptions-item>
          <a-descriptions-item label="最新错误">
            <CopyTextValue :value="listenerStatus?.latestError || '-'" />
          </a-descriptions-item>
        </a-descriptions>

        <div style="display: flex; justify-content: flex-end">
          <a-button :loading="statusLoading" @click="refreshAll">刷新状态与审计</a-button>
        </div>
      </a-space>
    </a-card>

    <QueryTableSection title="扫块审计">
      <template #query>
        <a-space wrap>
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
          <a-button @click="() => { query.contractAddress = ''; query.recordType = ''; query.status = ''; query.page = 1; fetchList(); }">重置</a-button>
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
        :scroll="{ x: 1400 }"
      />
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="扫块记录详情" :value="currentDetail" />
  </div>
</template>
