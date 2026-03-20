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
  merchantId: '',
  txHash: '',
  status: '',
  page: 1,
  pageSize: 20,
});

const columns = [
  { title: '支付ID', dataIndex: 'paymentId', width: 180 },
  { title: '订单ID', dataIndex: 'orderId', width: 180 },
  { title: '商户ID', dataIndex: 'merchantId', width: 160 },
  { title: '项目ID', dataIndex: 'projectId', width: 180 },
  { title: '金额', dataIndex: 'amount', width: 100 },
  { title: '手续费', dataIndex: 'fee', width: 100 },
  { title: '状态', dataIndex: 'status', width: 100 },
  { title: '交易哈希', dataIndex: 'txHash', ellipsis: true },
  { title: '确认时间', dataIndex: 'confirmedAt', width: 180 },
];

async function fetchList() {
  loading.value = true;
  try {
    const pageData = await adminApi.listPayments(query);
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
    <QueryTableSection title="支付记录">
      <template #query>
        <a-space wrap>
          <a-input v-model:value="query.merchantId" placeholder="商户ID" allow-clear style="width: 180px" />
          <a-input v-model:value="query.txHash" placeholder="交易哈希" allow-clear style="width: 280px" />
          <a-select v-model:value="query.status" placeholder="状态" allow-clear style="width: 140px">
            <a-select-option value="confirmed">confirmed</a-select-option>
          </a-select>
        </a-space>
      </template>
      <template #queryActions>
        <a-space>
          <a-button type="primary" @click="() => { query.page = 1; fetchList(); }">查询</a-button>
          <a-button @click="() => { query.merchantId = ''; query.txHash = ''; query.status = ''; query.page = 1; fetchList(); }">重置</a-button>
        </a-space>
      </template>
      <a-table
        :columns="columns"
        :data-source="items"
        :loading="loading"
        row-key="paymentId"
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

    <JsonDetailModal v-model:open="detailOpen" title="支付详情" :value="currentDetail" />
  </div>
</template>
