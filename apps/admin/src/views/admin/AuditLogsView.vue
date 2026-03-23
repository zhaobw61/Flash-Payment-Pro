<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';

import { adminApi } from '#/api';
import CopyTextValue from './components/CopyTextValue.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import QueryTableSection from './components/QueryTableSection.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);

const query = reactive({
  adminId: '',
  action: '',
  targetType: '',
  page: 1,
  pageSize: 20,
});

const columns = [
  { title: '时间', dataIndex: 'createdAt', width: 180 },
  { title: '管理员', dataIndex: 'username', width: 120 },
  { title: '动作', dataIndex: 'action', width: 220 },
  { title: '目标类型', dataIndex: 'targetType', width: 120 },
  { title: '目标ID', dataIndex: 'targetId', width: 180 },
  { title: '状态', dataIndex: 'status', width: 90 },
  { title: 'IP', dataIndex: 'ip', width: 140 },
  { title: 'UA', dataIndex: 'userAgent', ellipsis: true },
  { title: '操作', key: 'actions', width: 110, fixed: 'right' },
];

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listAuditLogs(query);
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

function openDetail(record: any) {
  currentDetail.value = buildAuditDetail(record);
  detailOpen.value = true;
}

function buildAuditDetail(record: any = {}) {
  const payload = record?.payload && typeof record.payload === 'object'
    ? JSON.stringify(record.payload)
    : (record?.payload ?? '');
  const result = record?.result && typeof record.result === 'object'
    ? JSON.stringify(record.result)
    : (record?.result ?? '');
  return {
    logId: record.logId || '-',
    adminId: record.adminId || '-',
    username: record.username || '-',
    action: record.action || '-',
    targetType: record.targetType || '-',
    targetId: record.targetId || '-',
    status: record.status || '-',
    ip: record.ip || '-',
    userAgent: record.userAgent || '-',
    payload: payload || '-',
    result: result || '-',
    createdAt: record.createdAt || '-',
    rawEvent: record,
  };
}

function resetQuery() {
  query.adminId = '';
  query.action = '';
  query.targetType = '';
  query.page = 1;
  fetchList();
}

onMounted(fetchList);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="管理员操作审计">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.adminId" placeholder="管理员ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.action" placeholder="动作关键字" allow-clear style="width: 220px" />
          <a-input v-model:value="query.targetType" placeholder="目标类型" allow-clear style="width: 160px" />
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="resetQuery">重置</a-button>
        </a-space>
      </template>

      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="logId"
        :custom-row="(record:any) => ({ onDblclick: () => openDetail(record) })"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1420 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="['targetId', 'action'].includes(String(column.dataIndex || ''))">
            <CopyTextValue :value="record[column.dataIndex]" />
          </template>
          <template v-else-if="column.key === 'actions'">
            <a-button size="small" @click="openDetail(record)">详情</a-button>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="审计日志详情" :value="currentDetail" show-raw />
  </div>
</template>
