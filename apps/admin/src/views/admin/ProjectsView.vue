<script setup lang="ts">
import { h, onMounted, reactive, ref } from 'vue';
import { Button, Space, Tag } from 'ant-design-vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);

const query = reactive({
  merchantId: '',
  keyword: '',
  status: '',
  page: 1,
  pageSize: 20,
});

const columns = [
  { title: '项目ID', dataIndex: 'projectId', width: 200 },
  { title: '名称', dataIndex: 'name', width: 180 },
  { title: '商户', dataIndex: ['merchant', 'merchantId'], width: 180 },
  { title: '模式', dataIndex: 'mode', width: 90 },
  {
    title: '状态',
    dataIndex: 'status',
    width: 100,
    customRender: ({ text }: any) => h(Tag, { color: text === 'active' ? 'green' : 'red' }, () => text),
  },
  { title: '合约地址', dataIndex: 'contractAddress', ellipsis: true },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'action',
    width: 220,
    customRender: ({ record }: any) =>
      h(Space, {}, () => [
        h(
          Button,
          { size: 'small', onClick: () => viewDetail(record) },
          () => '详情',
        ),
        h(
          Button,
          {
            size: 'small',
            type: 'primary',
            ghost: true,
            disabled: record.status === 'active',
            onClick: async () => {
              await adminApi.enableProject(record.projectId);
              await fetchList();
            },
          },
          () => '启用',
        ),
        h(
          Button,
          {
            size: 'small',
            danger: true,
            disabled: record.status === 'disabled',
            onClick: async () => {
              await adminApi.disableProject(record.projectId);
              await fetchList();
            },
          },
          () => '禁用',
        ),
      ]),
  },
];

function viewDetail(record: any) {
  currentDetail.value = record;
  detailOpen.value = true;
}

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listProjects(query);
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

function resetQuery() {
  query.merchantId = '';
  query.keyword = '';
  query.status = '';
  query.page = 1;
  fetchList();
}

onMounted(fetchList);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="项目管理">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.merchantId" placeholder="商户ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.keyword" placeholder="项目ID/名称/合约地址" allow-clear style="width: 260px" />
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
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="projectId"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1200 }"
      />
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="项目详情" :value="currentDetail" />
  </div>
</template>
