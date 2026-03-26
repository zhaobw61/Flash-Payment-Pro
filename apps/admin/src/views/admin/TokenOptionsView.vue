<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';

import { adminApi } from '#/api';
import FormActionModal from './components/FormActionModal.vue';
import JsonDetailModal from './components/JsonDetailModal.vue';
import QueryTableSection from './components/QueryTableSection.vue';

const loading = ref(false);
const items = ref<any[]>([]);
const chainOptions = ref<any[]>([]);
const editOpen = ref(false);
const editSaving = ref(false);
const detailOpen = ref(false);
const currentDetail = ref<any>(null);
const editModel = reactive({
  code: '',
  name: '',
  symbol: '',
  icon: '',
  status: 'active',
  sort: 100,
  contractAddress: '',
  decimals: 6,
});

const query = reactive({
  includeInactive: true,
  chain: '',
  network: '',
});

const chainList = computed(() => [...new Set((chainOptions.value || []).map((item) => String(item.chain || '').trim()).filter(Boolean))]);
const networkList = computed(() => {
  const chain = String(query.chain || '').trim();
  const items = chainOptions.value || [];
  const filtered = chain ? items.filter((item) => String(item.chain || '').trim() === chain) : items;
  return [...new Set(filtered.map((item) => String(item.network || '').trim()).filter(Boolean))];
});

const columns = [
  { title: '代码', dataIndex: 'code', width: 100 },
  { title: '名称', dataIndex: 'name', width: 150 },
  { title: '符号', dataIndex: 'symbol', width: 100 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '排序', dataIndex: 'sort', width: 90 },
  { title: '精度', dataIndex: 'decimals', width: 90 },
  { title: '是否原生币', dataIndex: 'isNative', width: 110, customRender: ({ text }: any) => (text ? '是' : '否') },
  { title: '合约地址', dataIndex: 'contractAddress', ellipsis: true },
  { title: '操作', key: 'action', width: 180 },
];

async function fetchList() {
  loading.value = true;
  try {
    const data = await adminApi.listTokenOptions({
      includeInactive: String(query.includeInactive),
      chain: query.chain || undefined,
      network: query.network || undefined,
    });
    items.value = data.items || [];
  } finally {
    loading.value = false;
  }
}

async function loadChainOptions() {
  const data = await adminApi.listChainNetworks({ includeInactive: true });
  chainOptions.value = data?.items || [];
}

function openEdit(record: any) {
  editModel.code = String(record?.code || '');
  editModel.name = String(record?.name || '');
  editModel.symbol = String(record?.symbol || '');
  editModel.icon = String(record?.icon || '');
  editModel.status = String(record?.status || 'active');
  editModel.sort = Number(record?.sort || 100);
  editModel.contractAddress = String(record?.contractAddress || '');
  editModel.decimals = Number(record?.decimals || 6);
  editOpen.value = true;
}

function openDetail(record: any) {
  currentDetail.value = buildTokenOptionDetail(record);
  detailOpen.value = true;
}

function buildTokenOptionDetail(record: any = {}) {
  return {
    token: record.code || '-',
    code: record.code || '-',
    name: record.name || '-',
    symbol: record.symbol || '-',
    chain: record.chain || '-',
    network: record.network || '-',
    status: record.status || '-',
    isNative: typeof record.isNative === 'boolean' ? String(record.isNative) : '-',
    contractAddress: record.isNative ? '-' : (record.contractAddress || '-'),
    decimals: record.decimals ?? '-',
    sort: record.sort ?? '-',
    icon: record.icon || '-',
    createdAt: record.createdAt || '-',
    updatedAt: record.updatedAt || '-',
  };
}

async function submitEdit() {
  editSaving.value = true;
  try {
    await adminApi.updateTokenOption(editModel.code, {
      name: editModel.name,
      symbol: editModel.symbol,
      icon: editModel.icon,
      status: editModel.status,
      sort: editModel.sort,
      contractAddress: editModel.contractAddress,
      decimals: editModel.decimals,
    });
    message.success('代币配置已更新');
    editOpen.value = false;
    await fetchList();
  } finally {
    editSaving.value = false;
  }
}

onMounted(fetchList);
onMounted(loadChainOptions);
</script>

<template>
  <div class="merchant-page">
    <QueryTableSection title="代币配置管理">
      <template #query>
        <a-space wrap>
          <a-switch v-model:checked="query.includeInactive" checked-children="含停用" un-checked-children="仅启用" />
          <a-select v-model:value="query.chain" placeholder="链" allow-clear style="width: 140px" @change="() => { query.network = ''; fetchList(); }">
            <a-select-option v-for="chain in chainList" :key="chain" :value="chain">{{ chain }}</a-select-option>
          </a-select>
          <a-select v-model:value="query.network" placeholder="网络" allow-clear style="width: 160px" @change="fetchList">
            <a-select-option v-for="network in networkList" :key="network" :value="network">{{ network }}</a-select-option>
          </a-select>
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="fetchList">刷新</a-button>
        </a-space>
      </template>

      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="code"
        :pagination="false"
        :scroll="{ x: 1200 }"
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.key === 'action'">
            <a-dropdown trigger="click">
              <a-button size="small">操作</a-button>
              <template #overlay>
                <a-menu>
                  <a-menu-item key="detail" @click="openDetail(record)">详情</a-menu-item>
                  <a-menu-item key="edit" @click="openEdit(record)">编辑</a-menu-item>
                </a-menu>
              </template>
            </a-dropdown>
          </template>
        </template>
      </a-table>
    </QueryTableSection>

    <FormActionModal
      v-model:open="editOpen"
      title="编辑代币配置"
      ok-text="保存"
      :loading="editSaving"
      @submit="submitEdit"
    >
      <a-form layout="vertical">
        <a-form-item label="代币代码">
          <a-input :value="editModel.code" disabled />
        </a-form-item>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="名称">
              <a-input v-model:value="editModel.name" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="符号">
              <a-input v-model:value="editModel.symbol" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="状态">
              <a-select v-model:value="editModel.status">
                <a-select-option value="active">active</a-select-option>
                <a-select-option value="inactive">inactive</a-select-option>
              </a-select>
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="排序">
              <a-input-number v-model:value="editModel.sort" :min="0" style="width: 100%" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-row :gutter="12">
          <a-col :span="12">
            <a-form-item label="精度">
              <a-input-number v-model:value="editModel.decimals" :min="0" style="width: 100%" />
            </a-form-item>
          </a-col>
          <a-col :span="12">
            <a-form-item label="图标URL">
              <a-input v-model:value="editModel.icon" />
            </a-form-item>
          </a-col>
        </a-row>
        <a-form-item label="合约地址">
          <a-input v-model:value="editModel.contractAddress" />
        </a-form-item>
      </a-form>
    </FormActionModal>

    <JsonDetailModal v-model:open="detailOpen" title="代币详情" :value="currentDetail" />
  </div>
</template>
