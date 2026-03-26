<script setup lang="ts">
import { onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';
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
  projectId: '',
  status: '',
  eventType: '',
  page: 1,
  pageSize: 20,
});

const columns = [
  { title: '投递ID', dataIndex: 'deliveryId', width: 170 },
  { title: '项目ID', dataIndex: 'projectId', width: 170 },
  { title: '事件类型', dataIndex: 'eventType', width: 150 },
  { title: '状态', dataIndex: 'status', width: 110 },
  { title: '尝试次数', dataIndex: 'attempt', width: 100 },
  { title: '响应码', dataIndex: 'responseCode', width: 100 },
  { title: '错误信息', dataIndex: 'errorMessage', ellipsis: true },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'action',
    width: 140,
  },
];

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listWebhookDeliveries(query);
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

async function retryDelivery(record: any) {
  if (!record?.deliveryId || !['failed', 'retrying'].includes(String(record?.status || ''))) return;
  await adminApi.retryWebhookDelivery(record.deliveryId);
  message.success('已触发重试');
  await fetchList();
}

onMounted(fetchList);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="Webhook 投递记录">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.projectId" placeholder="项目ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.eventType" placeholder="事件类型" allow-clear style="width: 180px" />
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 140px">
            <a-select-option value="pending">pending</a-select-option>
            <a-select-option value="success">success</a-select-option>
            <a-select-option value="failed">failed</a-select-option>
            <a-select-option value="retrying">retrying</a-select-option>
          </a-select>
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="() => { query.projectId = ''; query.eventType = ''; query.status = ''; query.page = 1; fetchList(); }">重置</a-button>
        </a-space>
      </template>
      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="deliveryId"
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
          <template v-if="['deliveryId', 'projectId'].includes(String(column.dataIndex || ''))">
            <CopyTextValue :value="record[column.dataIndex]" />
          </template>
          <template v-else-if="column.key === 'action'">
            <a-dropdown trigger="click">
              <a-button size="small">操作</a-button>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="detail" @click="openDetail(record)">详情</a-menu-item>
                  <a-menu-item
                    key="retry"
                    :disabled="!['failed', 'retrying'].includes(String(record?.status || ''))"
                    @click="retryDelivery(record)"
                  >
                    重试
                  </a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="投递详情" :value="currentDetail" show-raw />
  </div>
</template>
