<script setup>
import { message, Modal } from "ant-design-vue";
import { onMounted, reactive, ref } from "vue";
import { merchantApi } from "#/api/core/merchant";
import { fmtDate, fmtJson } from "#/utils/format";

const loading = ref(false);
const submitting = ref(false);
const projects = ref([]);
const credentialText = ref("");
const credentialOpen = ref(false);
const form = reactive({
  name: "",
  mode: "shared",
  chain: "tron",
  network: "nile",
});

async function loadProjects() {
  loading.value = true;
  try {
    const resp = await merchantApi.listProjects();
    projects.value = resp?.items || [];
  } finally {
    loading.value = false;
  }
}

async function createProject() {
  if (!form.name.trim()) {
    message.warning("请填写项目名称");
    return;
  }
  submitting.value = true;
  try {
    await merchantApi.createProject({
      name: form.name.trim(),
      mode: form.mode,
      chain: form.chain,
      network: form.network,
    });
    message.success("项目创建成功");
    form.name = "";
    await loadProjects();
  } catch (error) {
    message.error(error?.message || "创建项目失败");
  } finally {
    submitting.value = false;
  }
}

async function disableProject(projectId) {
  Modal.confirm({
    title: "确认禁用项目",
    content: "禁用后该项目不可继续下单。",
    onOk: async () => {
      await merchantApi.disableProject(projectId);
      message.success("项目已禁用");
      await loadProjects();
    },
  });
}

async function showCredentialStatus(projectId) {
  try {
    const resp = await merchantApi.credentialStatus(projectId);
    credentialText.value = fmtJson(resp);
    credentialOpen.value = true;
  } catch (error) {
    message.error(error?.message || "查询凭证失败");
  }
}

async function createCredential(projectId) {
  try {
    const resp = await merchantApi.createCredential(projectId);
    credentialText.value = fmtJson(resp);
    credentialOpen.value = true;
    message.success("凭证已生成");
  } catch (error) {
    message.error(error?.message || "生成凭证失败");
  }
}

async function rotateCredential(projectId) {
  try {
    const resp = await merchantApi.rotateCredential(projectId);
    credentialText.value = fmtJson(resp);
    credentialOpen.value = true;
    message.success("凭证已轮换");
  } catch (error) {
    message.error(error?.message || "轮换凭证失败");
  }
}

const columns = [
  { title: "项目ID", dataIndex: "projectId", key: "projectId" },
  { title: "名称", dataIndex: "name", key: "name" },
  { title: "模式", dataIndex: "mode", key: "mode" },
  { title: "状态", dataIndex: "status", key: "status" },
  { title: "合约地址", dataIndex: "contractAddress", key: "contractAddress" },
  { title: "创建时间", dataIndex: "createdAt", key: "createdAt" },
  { title: "操作", key: "actions", width: 300 },
];

onMounted(loadProjects);
</script>

<template>
  <div class="page">
    <a-space direction="vertical" size="large" style="width: 100%">
      <a-card title="创建项目" :bordered="false">
        <a-form layout="inline">
          <a-form-item label="项目名" required>
            <a-input v-model:value="form.name" placeholder="例如：Demo 项目" />
          </a-form-item>
          <a-form-item label="模式">
            <a-input v-model:value="form.mode" disabled />
          </a-form-item>
          <a-form-item label="链">
            <a-input v-model:value="form.chain" disabled />
          </a-form-item>
          <a-form-item label="网络">
            <a-input v-model:value="form.network" disabled />
          </a-form-item>
          <a-form-item>
            <a-button type="primary" :loading="submitting" @click="createProject">创建</a-button>
          </a-form-item>
        </a-form>
      </a-card>

      <a-card title="项目列表" :bordered="false">
        <a-table :columns="columns" :data-source="projects" :loading="loading" row-key="projectId" :scroll="{ x: 1180 }">
          <template #bodyCell="{ column, record }">
            <template v-if="column.key === 'status'">
              <a-tag :color="record.status === 'active' ? 'green' : 'default'">{{ record.status }}</a-tag>
            </template>
            <template v-else-if="column.key === 'projectId'">
              <span class="mono">{{ record.projectId }}</span>
            </template>
            <template v-else-if="column.key === 'contractAddress'">
              <span class="mono">{{ record.contractAddress }}</span>
            </template>
            <template v-else-if="column.key === 'createdAt'">
              {{ fmtDate(record.createdAt) }}
            </template>
            <template v-else-if="column.key === 'actions'">
              <a-space wrap>
                <a-button size="small" @click="showCredentialStatus(record.projectId)">凭证状态</a-button>
                <a-button size="small" @click="createCredential(record.projectId)">创建凭证</a-button>
                <a-button size="small" @click="rotateCredential(record.projectId)">轮换凭证</a-button>
                <a-button
                  size="small"
                  danger
                  :disabled="record.status !== 'active'"
                  @click="disableProject(record.projectId)"
                >
                  禁用
                </a-button>
              </a-space>
            </template>
          </template>
        </a-table>
      </a-card>
    </a-space>

    <a-modal
      v-model:open="credentialOpen"
      title="项目凭证"
      width="720px"
      :footer="null"
    >
      <pre class="json-block">{{ credentialText }}</pre>
    </a-modal>
  </div>
</template>
