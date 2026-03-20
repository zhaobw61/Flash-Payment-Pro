<script setup lang="ts">
import { reactive, ref, onMounted, h } from 'vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import FormActionModal from './components/FormActionModal.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const editing = reactive({ merchantId: '', projectLimit: 2 });
const formRef = ref();

const query = reactive({
  keyword: '',
  status: '',
  page: 1,
  pageSize: 20,
});

const columns = [
  { title: '商户ID', dataIndex: 'merchantId', width: 200 },
  { title: '钱包地址', dataIndex: 'walletAddress', ellipsis: true },
  { title: '等级', dataIndex: 'tier', width: 100 },
  {
    title: '状态',
    dataIndex: 'status',
    width: 100,
    customRender: ({ text }: any) => h('a-tag', { color: text === 'active' ? 'green' : 'red' }, () => text),
  },
  { title: '项目上限', dataIndex: 'projectLimit', width: 100 },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'action',
    width: 140,
    customRender: ({ record }: any) =>
      h(
        'a-button',
        {
          size: 'small',
          type: 'primary',
          ghost: true,
          onClick: () => openEdit(record),
        },
        () => '设置上限',
      ),
  },
];

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listMerchants(query);
    items.value = pageData.items || [];
    total.value = Number(pageData.total || 0);
  } finally {
    loading.value = false;
  }
}

function openEdit(record: any) {
  editing.merchantId = record.merchantId;
  editing.projectLimit = Number(record.projectLimit || 2);
  detailOpen.value = true;
}

async function submitEdit() {
  await formRef.value?.validate();
  await adminApi.updateMerchantProjectLimit(editing.merchantId, Number(editing.projectLimit || 2));
  detailOpen.value = false;
  await fetchList();
}

function resetQuery() {
  query.keyword = '';
  query.status = '';
  query.page = 1;
  fetchList();
}

onMounted(fetchList);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="商户管理">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.keyword" placeholder="商户ID/钱包地址" allow-clear style="width: 240px" />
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
        row-key="merchantId"
        :pagination="{
          current: query.page,
          pageSize: query.pageSize,
          total,
          showSizeChanger: true,
          onChange: (page:number, pageSize:number) => { query.page = page; query.pageSize = pageSize; fetchList(); },
        }"
        :scroll="{ x: 1000 }"
      />
    </QueryTableSection>

    <FormActionModal v-model:open="detailOpen" title="设置商户项目上限" ok-text="保存" @submit="submitEdit">
      <a-form ref="formRef" layout="vertical" :model="editing">
        <a-form-item label="商户ID">
          <a-input :value="editing.merchantId" disabled />
        </a-form-item>
        <a-form-item
          label="项目上限"
          name="projectLimit"
          :rules="[
            { required: true, message: '请输入项目上限' },
            { type: 'number', min: 1, message: '至少为1' },
          ]"
        >
          <a-input-number v-model:value="editing.projectLimit" :min="1" style="width: 100%" />
        </a-form-item>
      </a-form>
    </FormActionModal>
  </div>
</template>
