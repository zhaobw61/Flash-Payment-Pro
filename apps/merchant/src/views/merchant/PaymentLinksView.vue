<script setup>
import { message, Modal } from "ant-design-vue";
import { onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate, fmtJson } from "#/utils/format";

const loading = ref(false);
const submitting = ref(false);
const projects = ref([]);
const links = ref([]);
const createResult = ref(null);
const filter = reactive({
  projectId: "",
});
const form = reactive({
  projectId: "",
  name: "",
  amount: "10",
  token: "TRX",
});

async function loadProjects() {
  const resp = await merchantApi.listProjects();
  projects.value = (resp?.items || []).filter((x) => x.status === "active");
  if (!form.projectId && projects.value[0]?.projectId) form.projectId = projects.value[0].projectId;
}

async function loadLinks() {
  loading.value = true;
  try {
    const resp = await merchantApi.listPaymentLinks({
      projectId: filter.projectId || undefined,
    });
    links.value = resp?.items || [];
  } finally {
    loading.value = false;
  }
}

async function createLink() {
  if (!form.projectId || !form.name.trim()) {
    message.warning("请填写完整固定收款信息");
    return;
  }
  submitting.value = true;
  try {
    const resp = await merchantApi.createPaymentLink({
      projectId: form.projectId,
      name: form.name.trim(),
      amount: form.amount,
      token: form.token,
    });
    createResult.value = resp;
    message.success("固定收款码创建成功");
    form.name = "";
    await loadLinks();
  } catch (error) {
    message.error(error?.message || "创建固定收款码失败");
  } finally {
    submitting.value = false;
  }
}

async function disableLink(paymentLinkId) {
  Modal.confirm({
    title: "确认禁用固定收款码",
    content: "禁用后买家无法再继续下单支付。",
    onOk: async () => {
      await merchantApi.disablePaymentLink(paymentLinkId);
      message.success("固定收款码已禁用");
      await loadLinks();
    },
  });
}

function copyText(text) {
  navigator.clipboard.writeText(text || "");
  message.success("已复制");
}

const columns = [
  { title: "收款码ID", dataIndex: "paymentLinkId", key: "paymentLinkId", width: 240 },
  { title: "项目ID", dataIndex: "projectId", key: "projectId", width: 200 },
  { title: "名称", dataIndex: "name", key: "name", width: 220 },
  { title: "金额", dataIndex: "amount", key: "amount", width: 100 },
  { title: "币种", dataIndex: "token", key: "token", width: 90 },
  { title: "状态", dataIndex: "status", key: "status", width: 110 },
  { title: "checkoutUrl", dataIndex: "checkoutUrl", key: "checkoutUrl", width: 280 },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt", width: 180 },
  { title: "操作", key: "actions", width: 160 },
];

onMounted(async () => {
  await loadProjects();
  await loadLinks();
});
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <a-card title="创建固定收款码" :bordered="false">
        <a-form layout="inline">
          <a-form-item label="项目" required>
            <a-select
              v-model:value="form.projectId"
              style="width: 280px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
          </a-form-item>
          <a-form-item label="名称" required>
            <a-input v-model:value="form.name" placeholder="例如：苹果 10 元/斤" style="width: 220px" />
          </a-form-item>
          <a-form-item label="金额" required>
            <a-input v-model:value="form.amount" style="width: 120px" />
          </a-form-item>
          <a-form-item label="币种">
            <a-input v-model:value="form.token" style="width: 100px" />
          </a-form-item>
          <a-form-item>
            <a-button type="primary" :loading="submitting" @click="createLink">创建</a-button>
          </a-form-item>
        </a-form>
      </a-card>

      <a-card title="固定收款码列表" :bordered="false">
        <template #extra>
          <a-space>
            <a-select
              v-model:value="filter.projectId"
              allow-clear
              placeholder="按项目筛选"
              style="width: 280px"
              :options="projects.map((x) => ({ label: `${x.name} (${x.projectId})`, value: x.projectId }))"
            />
            <a-button @click="loadLinks">查询</a-button>
          </a-space>
        </template>

        <a-table :columns="columns" :data-source="links" :loading="loading" row-key="paymentLinkId" :scroll="{ x: 1750 }">
          <template #bodyCell="{ column, record }">
            <template v-if="['paymentLinkId', 'projectId'].includes(column.key)">
              <span class="mono">{{ record[column.key] }}</span>
            </template>
            <template v-else-if="column.key === 'status'">
              <a-tag :color="record.status === 'active' ? 'green' : 'default'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'checkoutUrl'">
              <a-button type="link" @click="copyText(record.checkoutUrl)">{{ record.checkoutUrl }}</a-button>
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space>
                <a-button size="small" @click="copyText(record.checkoutUrl)">复制链接</a-button>
                <a-button size="small" danger :disabled="record.status !== 'active'" @click="disableLink(record.paymentLinkId)">
                  禁用
                </a-button>
              </a-space>
            </template>
          </template>
        </a-table>
      </a-card>

      <a-card v-if="createResult" title="最近创建结果" :bordered="false">
        <pre class="json-block">{{ fmtJson(createResult) }}</pre>
      </a-card>
    </a-space>
  </div>
</template>
