<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';

import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';
import {
  ensureAddress,
  getSharedContract,
  hydrateTronWalletState,
  refreshOwnerStatus,
  toText,
  tronWalletState,
} from '#/utils/tron-wallet';

const NATIVE_TOKEN_HEX = '410000000000000000000000000000000000000000';

const loading = reactive({
  read: false,
  write: false,
});

const viewState = reactive({
  signerAddress: '',
  paused: false,
  paymentFeeRate: '0',
  withdrawFeeRate: '0',
  ownerNativeFeeBalance: '0',
});

const form = reactive({
  setPaymentFeeRate: 15,
  setWithdrawFeeRate: 15,
  ownerWithdrawTrxAmountSun: '',
  ownerWithdrawTrxTo: '',
  ownerWithdrawTokenAddress: '',
  ownerWithdrawTokenAmountSun: '',
  ownerWithdrawTokenTo: '',
});

const resultModalOpen = ref(false);
const resultText = ref('');

function ensureOwnerPermission() {
  if (!tronWalletState.walletAddress) throw new Error('请先连接 TronLink 钱包');
  if (!tronWalletState.ownerAddress) throw new Error('请先读取合约状态');
  if (!tronWalletState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行写操作');
}

async function refreshContractState() {
  loading.read = true;
  try {
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const [signer, paused, paymentFeeRate, withdrawFeeRate, ownerNativeFeeBalance] = await Promise.all([
      contract.signer().call(),
      contract.paused().call(),
      contract.paymentFeeRate().call(),
      contract.withdrawFeeRate().call(),
      contract.getOwnerFeeBalance(NATIVE_TOKEN_HEX).call(),
    ]);

    viewState.signerAddress = toText(signer);
    viewState.paused = String(paused) === 'true' || paused === true;
    viewState.paymentFeeRate = toText(paymentFeeRate);
    viewState.withdrawFeeRate = toText(withdrawFeeRate);
    viewState.ownerNativeFeeBalance = toText(ownerNativeFeeBalance);
  } catch (error: any) {
    message.error(error?.message || '读取合约状态失败');
  } finally {
    loading.read = false;
  }
}

async function runOwnerAction(actionName: string, fn: () => Promise<any>) {
  loading.write = true;
  try {
    await refreshOwnerStatus(SHARED_PAYMENT_ABI as any);
    ensureOwnerPermission();
    const txid = await fn();
    resultText.value = `${actionName} 成功\n交易哈希: ${toText(txid)}`;
    resultModalOpen.value = true;
    message.success(`${actionName} 已提交`);
    await refreshContractState();
  } catch (error: any) {
    message.error(error?.message || `${actionName} 失败`);
  } finally {
    loading.write = false;
  }
}

function setGlobalPaymentFee() {
  runOwnerAction('设置全局支付费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.setPaymentFeeRate(Number(form.setPaymentFeeRate || 0)).send();
  });
}

function setGlobalWithdrawFee() {
  runOwnerAction('设置全局提现费率', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.setWithdrawFeeRate(Number(form.setWithdrawFeeRate || 0)).send();
  });
}

function pauseContract() {
  runOwnerAction('暂停合约', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.pause().send();
  });
}

function unpauseContract() {
  runOwnerAction('恢复合约', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    return contract.unpause().send();
  });
}

function withdrawOwnerTrxFees() {
  runOwnerAction('提取 TRX 手续费', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const to = ensureAddress(form.ownerWithdrawTrxTo, '提取目标地址');
    const amountSun = String(form.ownerWithdrawTrxAmountSun || '').trim();
    if (!amountSun) throw new Error('提取金额（Sun）不能为空');
    return contract.ownerWithdrawTRXFees(amountSun, to).send();
  });
}

function withdrawOwnerTokenFees() {
  runOwnerAction('提取代币手续费', async () => {
    const contract = await getSharedContract(SHARED_PAYMENT_ABI as any);
    const token = ensureAddress(form.ownerWithdrawTokenAddress, '代币地址');
    const to = ensureAddress(form.ownerWithdrawTokenTo, '提取目标地址');
    const amountSun = String(form.ownerWithdrawTokenAmountSun || '').trim();
    if (!amountSun) throw new Error('提取金额（最小单位）不能为空');
    return contract.ownerWithdrawTokenFees(token, amountSun, to).send();
  });
}

const ownerTagColor = computed(() => (tronWalletState.isOwner ? 'green' : 'red'));

onMounted(async () => {
  await hydrateTronWalletState();
  await refreshContractState();
});
</script>

<template>
  <div class="merchant-page">
    <a-space direction="vertical" style="width: 100%" :size="16">
      <a-card :bordered="false" title="合约管理（仅 TronLink + 合约管理员）">
        <a-space wrap>
          <a-button :loading="loading.read" @click="refreshContractState">读取合约状态</a-button>
          <a-tag color="blue">合约: {{ tronWalletState.contractAddress || '-' }}</a-tag>
        </a-space>

        <a-descriptions bordered size="small" :column="2" style="margin-top: 16px">
          <a-descriptions-item label="当前钱包">{{ tronWalletState.walletAddress || '-' }}</a-descriptions-item>
          <a-descriptions-item label="合约 owner">
            {{ tronWalletState.ownerAddress || '-' }}
            <a-tag style="margin-left: 8px" :color="ownerTagColor">
              {{ tronWalletState.isOwner ? '当前钱包=owner' : '当前钱包不是owner' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="签名地址">{{ viewState.signerAddress || '-' }}</a-descriptions-item>
          <a-descriptions-item label="暂停状态">
            <a-tag :color="viewState.paused ? 'red' : 'green'">{{ viewState.paused ? 'paused' : 'running' }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="全局支付费率(bps)">{{ viewState.paymentFeeRate }}</a-descriptions-item>
          <a-descriptions-item label="全局提现费率(bps)">{{ viewState.withdrawFeeRate }}</a-descriptions-item>
          <a-descriptions-item label="owner TRX 手续费余额(sun)">
            {{ viewState.ownerNativeFeeBalance }}
          </a-descriptions-item>
        </a-descriptions>
      </a-card>

      <a-row :gutter="[16, 16]">
        <a-col :xs="24" :xl="12">
          <a-card :bordered="false" title="全局费率与暂停控制">
            <a-space direction="vertical" style="width: 100%">
              <a-form layout="vertical">
                <a-row :gutter="12">
                  <a-col :span="12">
                    <a-form-item label="全局支付费率(bps)">
                      <a-input-number v-model:value="form.setPaymentFeeRate" :min="0" :max="9500" style="width: 100%" />
                    </a-form-item>
                  </a-col>
                  <a-col :span="12" class="form-action-end">
                    <a-button type="primary" :loading="loading.write" @click="setGlobalPaymentFee">
                      设置支付费率
                    </a-button>
                  </a-col>
                </a-row>
                <a-row :gutter="12">
                  <a-col :span="12">
                    <a-form-item label="全局提现费率(bps)">
                      <a-input-number v-model:value="form.setWithdrawFeeRate" :min="0" :max="9500" style="width: 100%" />
                    </a-form-item>
                  </a-col>
                  <a-col :span="12" class="form-action-end">
                    <a-button type="primary" :loading="loading.write" @click="setGlobalWithdrawFee">
                      设置提现费率
                    </a-button>
                  </a-col>
                </a-row>
              </a-form>
              <a-space>
                <a-button danger :loading="loading.write" @click="pauseContract">暂停合约</a-button>
                <a-button type="primary" ghost :loading="loading.write" @click="unpauseContract">
                  恢复合约
                </a-button>
              </a-space>
            </a-space>
          </a-card>
        </a-col>

        <a-col :xs="24" :xl="12">
          <a-card :bordered="false" title="owner 提现（TRX 手续费余额）">
            <a-form layout="vertical">
              <a-form-item label="提现金额(sun)">
                <a-input v-model:value="form.ownerWithdrawTrxAmountSun" placeholder="例如 1000000" />
              </a-form-item>
              <a-form-item label="到账地址">
                <a-input v-model:value="form.ownerWithdrawTrxTo" placeholder="T 开头地址" />
              </a-form-item>
              <a-button type="primary" :loading="loading.write" @click="withdrawOwnerTrxFees">提取 TRX 手续费</a-button>
            </a-form>
          </a-card>
        </a-col>

        <a-col :xs="24" :xl="12">
          <a-card :bordered="false" title="owner 提现（代币手续费余额）">
            <a-form layout="vertical">
              <a-form-item label="代币合约地址">
                <a-input v-model:value="form.ownerWithdrawTokenAddress" placeholder="T 开头代币地址" />
              </a-form-item>
              <a-form-item label="提现金额(最小单位)">
                <a-input v-model:value="form.ownerWithdrawTokenAmountSun" placeholder="例如 1000000" />
              </a-form-item>
              <a-form-item label="到账地址">
                <a-input v-model:value="form.ownerWithdrawTokenTo" placeholder="T 开头地址" />
              </a-form-item>
              <a-button type="primary" :loading="loading.write" @click="withdrawOwnerTokenFees">
                提取代币手续费
              </a-button>
            </a-form>
          </a-card>
        </a-col>
      </a-row>
    </a-space>

    <a-modal v-model:open="resultModalOpen" title="链上操作结果" :footer="null">
      <pre class="json-block">{{ resultText }}</pre>
    </a-modal>
  </div>
</template>
