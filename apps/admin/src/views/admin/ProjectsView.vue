<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue';
import { Tag } from 'ant-design-vue';
import { adminApi } from '#/api';
import QueryTableSection from './components/QueryTableSection.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import AddressToggleValue from './components/AddressToggleValue.vue';
import CopyTextValue from './components/CopyTextValue.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const chainOptions = ref<any[]>([]);
const total = ref(0);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);

const query = reactive({
  merchantId: '',
  keyword: '',
  status: '',
  chain: '',
  network: '',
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

const columns = [
  { title: '项目ID', dataIndex: 'projectId', width: 200 },
  { title: '名称', dataIndex: 'name', width: 180 },
  { title: '商户', dataIndex: ['merchant', 'merchantId'], width: 180 },
  { title: '模式', dataIndex: 'mode', width: 90 },
  { title: '链', dataIndex: 'chain', width: 100 },
  { title: '网络', dataIndex: 'network', width: 100 },
  {
    title: '状态',
    dataIndex: 'status',
    width: 100,
    customRender: ({ text }: any) => h(Tag, { color: text === 'active' ? 'green' : 'red' }, () => text),
  },
  { title: '合约地址', dataIndex: 'contractAddress', ellipsis: true },
  { title: '支持邮箱', dataIndex: 'supportEmail', width: 220 },
  { title: '支持TG', dataIndex: 'supportTelegram', width: 180 },
  { title: '创建时间', dataIndex: 'createdAt', width: 180 },
  {
    title: '操作',
    key: 'action',
    width: 140,
  },
];

function viewDetail(record: any) {
  currentDetail.value = buildProjectDetail(record);
  detailOpen.value = true;
}

function buildProjectDetail(record: any = {}) {
  return {
    projectId: record.projectId || '-',
    merchantId: record.merchantId || record?.merchant?.merchantId || '-',
    name: record.name || '-',
    mode: record.mode || '-',
    status: record.status || '-',
    chain: record.chain || '-',
    network: record.network || '-',
    contractAddress: record.contractAddress || '-',
    recipientAddress: record.recipientAddress || '-',
    signerAddress: record.signerAddress || '-',
    brandName: record.brandName || '-',
    supportEmail: record.supportEmail || '-',
    supportTelegram: record.supportTelegram || '-',
    createdAt: record.createdAt || '-',
    updatedAt: record.updatedAt || '-',
  };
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

async function enableProjectItem(record: any) {
  if (!record?.projectId || record?.status === 'active') return;
  await adminApi.enableProject(record.projectId);
  await fetchList();
}

async function disableProjectItem(record: any) {
  if (!record?.projectId || record?.status === 'disabled') return;
  await adminApi.disableProject(record.projectId);
  await fetchList();
}

async function loadChainOptions() {
  const data = await adminApi.listChainNetworks({ includeInactive: true });
  chainOptions.value = data?.items || [];
}

function resetQuery() {
  query.merchantId = '';
  query.keyword = '';
  query.status = '';
  query.chain = '';
  query.network = '';
  query.page = 1;
  fetchList();
}

onMounted(fetchList);
onMounted(loadChainOptions);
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
          <a-select v-model:value="query.chain" placeholder="链" allow-clear style="width: 120px" @change="() => { query.network = ''; }">
            <a-select-option v-for="chain in chainList" :key="chain" :value="chain">{{ chain }}</a-select-option>
          </a-select>
          <a-select v-model:value="query.network" placeholder="网络" allow-clear style="width: 140px">
            <a-select-option v-for="network in networkList" :key="network" :value="network">{{ network }}</a-select-option>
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
        :scroll="{ x: 1600 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'projectId'">
            <CopyTextValue :value="record.projectId" />
          </template>
          <template v-else-if="column.dataIndex === 'contractAddress'">
            <AddressToggleValue :value="record.contractAddress || ''" short />
          </template>
          <template v-else-if="column.dataIndex === 'chain'">
            <a-tag color="blue">{{ String(record.chain || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.dataIndex === 'network'">
            <a-tag color="purple">{{ String(record.network || '-').toUpperCase() }}</a-tag>
          </template>
          <template v-else-if="column.key === 'action'">
            <a-dropdown trigger="click">
              <a-button size="small">操作</a-button>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="detail" @click="viewDetail(record)">详情</a-menu-item>
                  <a-menu-item key="enable" :disabled="record.status === 'active'" @click="enableProjectItem(record)">启用</a-menu-item>
                  <a-menu-item key="disable" :disabled="record.status === 'disabled'" @click="disableProjectItem(record)">禁用</a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <JsonDetailModal v-model:open="detailOpen" title="项目详情" :value="currentDetail" />
  </div>
</template>
