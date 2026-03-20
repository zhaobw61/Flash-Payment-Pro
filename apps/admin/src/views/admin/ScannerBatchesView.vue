<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);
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

onMounted(fetchList);
</script>

<template>
  <div class="merchant-page">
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
