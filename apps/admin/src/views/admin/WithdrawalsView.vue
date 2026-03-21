<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import CopyTextValue from './components/CopyTextValue.vue';

const loading = ref(false);
const items = ref<any[]>([]);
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
  dateRange: [],
  page: 1,
  pageSize: 20,
});

function dateText(input: any) {
  if (input && typeof input?.format === 'function') return input.format('YYYY-MM-DD');
  return undefined;
}

const columns = [
  { title: '提现ID', dataIndex: 'withdrawalId', width: 170 },
  { title: '商户ID', dataIndex: 'merchantId', width: 170 },
  { title: '项目ID', dataIndex: 'projectId', width: 170 },
  { title: '代币', dataIndex: 'token', width: 90 },
  { title: '金额', dataIndex: 'amount', width: 110 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '来源', dataIndex: 'source', width: 100 },
  { title: '交易哈希', dataIndex: 'txid', ellipsis: true },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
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

function openDetail(record: any) {
  currentDetail.value = record;
  detailOpen.value = true;
}

onMounted(fetchList);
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
          <a-button @click="() => { query.merchantId = ''; query.projectId = ''; query.token = ''; query.status = ''; query.source = ''; query.txid = ''; query.toAddress = ''; query.dateRange = []; query.page = 1; fetchList(); }">重置</a-button>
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
        :scroll="{ x: 1400 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="['withdrawalId', 'merchantId', 'projectId', 'txid'].includes(String(column.dataIndex || ''))">
            <CopyTextValue :value="record[column.dataIndex]" />
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="提现详情" :value="currentDetail" />
  </div>
</template>
