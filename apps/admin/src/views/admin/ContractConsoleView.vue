<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue';
import { message } from 'ant-design-vue';
import { adminApi } from '#/api';
import { SHARED_PAYMENT_ABI } from '#/constants/sharedPaymentAbi';

const NATIVE_TOKEN_HEX = '410000000000000000000000000000000000000000';

const loading = reactive({
  connect: false,
  read: false,
  write: false,
});

const tronState = reactive({
  ready: false,
  walletAddress: '',
  contractAddress: '',
  ownerAddress: '',
  signerAddress: '',
  paused: false,
  paymentFeeRate: '0',
  withdrawFeeRate: '0',
  ownerNativeFeeBalance: '0',
  isOwner: false,
});

const form = reactive({
  setPaymentFeeRate: 15,
  setWithdrawFeeRate: 15,
  merchantAddress: '',
  merchantPaymentFeeRate: 15,
  merchantWithdrawFeeRate: 15,
  ownerWithdrawTrxAmountSun: '',
  ownerWithdrawTrxTo: '',
  ownerWithdrawTokenAddress: '',
  ownerWithdrawTokenAmountSun: '',
  ownerWithdrawTokenTo: '',
});

const merchantRatePreview = reactive({
  paymentEnabled: false,
  paymentConfigured: '-',
  paymentEffective: '-',
  withdrawEnabled: false,
  withdrawConfigured: '-',
  withdrawEffective: '-',
});

const resultModalOpen = ref(false);
const resultText = ref('');

function getTronWeb() {
  return (window as any)?.tronWeb || (window as any)?.tronLink?.tronWeb;
}

function toText(value: any) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'bigint') return value.toString();
  if (typeof value === 'object' && typeof value.toString === 'function') return value.toString();
  return String(value);
}

function extractTupleValue(tuple: any, key: string, index: number) {
  if (!tuple) return '';
  if (tuple[key] !== undefined) return toText(tuple[key]);
  return toText(tuple[index]);
}

function normalizeAddress(address: string) {
  const tronWeb = getTronWeb();
  const raw = String(address || '').trim();
  if (!tronWeb || !raw) return raw.toLowerCase();
  try {
    return String(tronWeb.address.toHex(raw) || '').toLowerCase();
  } catch {
    return raw.toLowerCase();
  }
}

function sameAddress(a: string, b: string) {
  const left = normalizeAddress(a);
  const right = normalizeAddress(b);
  return Boolean(left) && left === right;
}

function ensureAddress(address: string, fieldName: string) {
  const tronWeb = getTronWeb();
  const raw = String(address || '').trim();
  if (!raw) throw new Error(`${fieldName} 不能为空`);
  if (!tronWeb) throw new Error('TronLink 未注入，无法校验地址');
  try {
    tronWeb.address.toHex(raw);
  } catch {
    throw new Error(`${fieldName} 不是有效的 Tron 地址`);
  }
  return raw;
}

async function connectWallet() {
  loading.connect = true;
  try {
    const tronLink = (window as any)?.tronLink;
    if (!tronLink?.request) {
      throw new Error('未检测到 TronLink，请在 TronLink 环境中打开');
    }
    await tronLink.request({ method: 'tron_requestAccounts' });
    const tronWeb = getTronWeb();
    const walletAddress = String(tronWeb?.defaultAddress?.base58 || '').trim();
    if (!walletAddress) throw new Error('未获取到钱包地址');
    tronState.walletAddress = walletAddress;
    tronState.ready = true;
    message.success(`已连接钱包：${walletAddress}`);
  } catch (error: any) {
    message.error(error?.message || '连接钱包失败');
  } finally {
    loading.connect = false;
  }
}

async function getContract() {
  const tronWeb = getTronWeb();
  if (!tronWeb) throw new Error('TronLink 未注入，请在 TronLink 环境中使用');
  if (!tronState.contractAddress) throw new Error('请先填写合约地址');
  return tronWeb.contract(SHARED_PAYMENT_ABI as any, tronState.contractAddress);
}

async function loadDefaultContractAddress() {
  try {
    const config = await adminApi.getTronConfig();
    const address = String(config?.contracts?.shared || '').trim();
    if (address && !tronState.contractAddress) {
      tronState.contractAddress = address;
    }
  } catch {
    // ignore
  }
}

async function refreshContractState() {
  loading.read = true;
  try {
    const contract = await getContract();
    const [owner, signer, paused, paymentFeeRate, withdrawFeeRate, ownerNativeFeeBalance] = await Promise.all([
      contract.owner().call(),
      contract.signer().call(),
      contract.paused().call(),
      contract.paymentFeeRate().call(),
      contract.withdrawFeeRate().call(),
      contract.getOwnerFeeBalance(NATIVE_TOKEN_HEX).call(),
    ]);

    tronState.ownerAddress = toText(owner);
    tronState.signerAddress = toText(signer);
    tronState.paused = String(paused) === 'true' || paused === true;
    tronState.paymentFeeRate = toText(paymentFeeRate);
    tronState.withdrawFeeRate = toText(withdrawFeeRate);
    tronState.ownerNativeFeeBalance = toText(ownerNativeFeeBalance);
    tronState.isOwner = !!tronState.walletAddress && sameAddress(tronState.walletAddress, tronState.ownerAddress);
  } catch (error: any) {
    message.error(error?.message || '读取合约状态失败');
  } finally {
    loading.read = false;
  }
}

async function queryMerchantRates() {
  loading.read = true;
  try {
    const merchantAddress = ensureAddress(form.merchantAddress, '商户地址');
    const contract = await getContract();
    const [paymentRate, withdrawRate] = await Promise.all([
      contract.getMerchantPaymentFeeRate(merchantAddress).call(),
      contract.getMerchantWithdrawFeeRate(merchantAddress).call(),
    ]);

    merchantRatePreview.paymentEnabled = extractTupleValue(paymentRate, 'enabled', 0) === 'true';
    merchantRatePreview.paymentConfigured = extractTupleValue(paymentRate, 'configuredRate', 1);
    merchantRatePreview.paymentEffective = extractTupleValue(paymentRate, 'effectiveRate', 2);
    merchantRatePreview.withdrawEnabled = extractTupleValue(withdrawRate, 'enabled', 0) === 'true';
    merchantRatePreview.withdrawConfigured = extractTupleValue(withdrawRate, 'configuredRate', 1);
    merchantRatePreview.withdrawEffective = extractTupleValue(withdrawRate, 'effectiveRate', 2);
  } catch (error: any) {
    message.error(error?.message || '查询商户费率失败');
  } finally {
    loading.read = false;
  }
}

function ensureOwnerPermission() {
  if (!tronState.walletAddress) throw new Error('请先连接 TronLink 钱包');
  if (!tronState.ownerAddress) throw new Error('请先读取合约状态');
  if (!tronState.isOwner) throw new Error('当前钱包不是合约管理员（owner），无权执行写操作');
}

async function runOwnerAction(actionName: string, fn: () => Promise<any>) {
  loading.write = true;
  try {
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
    const contract = await getContract();
    return contract.setPaymentFeeRate(Number(form.setPaymentFeeRate || 0)).send();
  });
}

function setGlobalWithdrawFee() {
  runOwnerAction('设置全局提现费率', async () => {
    const contract = await getContract();
    return contract.setWithdrawFeeRate(Number(form.setWithdrawFeeRate || 0)).send();
  });
}

function setMerchantPaymentFee() {
  runOwnerAction('设置商户支付费率', async () => {
    const contract = await getContract();
    const merchant = ensureAddress(form.merchantAddress, '商户地址');
    return contract.setMerchantPaymentFeeRate(merchant, Number(form.merchantPaymentFeeRate || 0)).send();
  });
}

function clearMerchantPaymentFee() {
  runOwnerAction('清除商户支付费率', async () => {
    const contract = await getContract();
    const merchant = ensureAddress(form.merchantAddress, '商户地址');
    return contract.clearMerchantPaymentFeeRate(merchant).send();
  });
}

function setMerchantWithdrawFee() {
  runOwnerAction('设置商户提现费率', async () => {
    const contract = await getContract();
    const merchant = ensureAddress(form.merchantAddress, '商户地址');
    return contract.setMerchantWithdrawFeeRate(merchant, Number(form.merchantWithdrawFeeRate || 0)).send();
  });
}

function clearMerchantWithdrawFee() {
  runOwnerAction('清除商户提现费率', async () => {
    const contract = await getContract();
    const merchant = ensureAddress(form.merchantAddress, '商户地址');
    return contract.clearMerchantWithdrawFeeRate(merchant).send();
  });
}

function pauseContract() {
  runOwnerAction('暂停合约', async () => {
    const contract = await getContract();
    return contract.pause().send();
  });
}

function unpauseContract() {
  runOwnerAction('恢复合约', async () => {
    const contract = await getContract();
    return contract.unpause().send();
  });
}

function withdrawOwnerTrxFees() {
  runOwnerAction('提取 TRX 手续费', async () => {
    const contract = await getContract();
    const to = ensureAddress(form.ownerWithdrawTrxTo, '提取目标地址');
    const amountSun = String(form.ownerWithdrawTrxAmountSun || '').trim();
    if (!amountSun) throw new Error('提取金额（Sun）不能为空');
    return contract.ownerWithdrawTRXFees(amountSun, to).send();
  });
}

function withdrawOwnerTokenFees() {
  runOwnerAction('提取代币手续费', async () => {
    const contract = await getContract();
    const token = ensureAddress(form.ownerWithdrawTokenAddress, '代币地址');
    const to = ensureAddress(form.ownerWithdrawTokenTo, '提取目标地址');
    const amountSun = String(form.ownerWithdrawTokenAmountSun || '').trim();
    if (!amountSun) throw new Error('提取金额（最小单位）不能为空');
    return contract.ownerWithdrawTokenFees(token, amountSun, to).send();
  });
}

const ownerTagColor = computed(() => (tronState.isOwner ? 'green' : 'red'));

onMounted(async () => {
  await loadDefaultContractAddress();
});
</script>

<template>
  <div class="merchant-page">
    <a-space direction="vertical" style="width: 100%" :size="16">
      <a-card :bordered="false" title="合约管理（仅 TronLink + 合约管理员）">
        <a-alert
          type="warning"
          show-icon
          message="该页面必须在 TronLink 注入环境中使用，且当前连接钱包必须是合约 owner。"
          style="margin-bottom: 12px"
        />

        <a-space wrap>
          <a-button type="primary" :loading="loading.connect" @click="connectWallet">连接 TronLink</a-button>
          <a-input
            v-model:value="tronState.contractAddress"
            placeholder="合约地址（T 开头）"
            style="width: 420px"
          />
          <a-button :loading="loading.read" @click="refreshContractState">读取合约状态</a-button>
        </a-space>

        <a-descriptions bordered size="small" :column="2" style="margin-top: 16px">
          <a-descriptions-item label="当前钱包">{{ tronState.walletAddress || '-' }}</a-descriptions-item>
          <a-descriptions-item label="合约 owner">
            {{ tronState.ownerAddress || '-' }}
            <a-tag style="margin-left: 8px" :color="ownerTagColor">
              {{ tronState.isOwner ? '当前钱包=owner' : '当前钱包不是owner' }}
            </a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="签名地址">{{ tronState.signerAddress || '-' }}</a-descriptions-item>
          <a-descriptions-item label="暂停状态">
            <a-tag :color="tronState.paused ? 'red' : 'green'">{{ tronState.paused ? 'paused' : 'running' }}</a-tag>
          </a-descriptions-item>
          <a-descriptions-item label="全局支付费率(bps)">{{ tronState.paymentFeeRate }}</a-descriptions-item>
          <a-descriptions-item label="全局提现费率(bps)">{{ tronState.withdrawFeeRate }}</a-descriptions-item>
          <a-descriptions-item label="owner TRX 手续费余额(sun)">
            {{ tronState.ownerNativeFeeBalance }}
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
          <a-card :bordered="false" title="商户费率管理">
            <a-form layout="vertical">
              <a-form-item label="商户地址">
                <a-input v-model:value="form.merchantAddress" placeholder="T 开头商户地址" />
              </a-form-item>
              <a-space wrap style="margin-bottom: 12px">
                <a-button :loading="loading.read" @click="queryMerchantRates">查询商户费率</a-button>
                <a-tag color="blue">支付生效: {{ merchantRatePreview.paymentEffective }}</a-tag>
                <a-tag color="purple">提现生效: {{ merchantRatePreview.withdrawEffective }}</a-tag>
              </a-space>
              <a-row :gutter="12">
                <a-col :span="12">
                  <a-form-item label="商户支付费率(bps)">
                    <a-input-number
                      v-model:value="form.merchantPaymentFeeRate"
                      :min="0"
                      :max="9500"
                      style="width: 100%"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="12" class="form-action-end">
                  <a-space>
                    <a-button type="primary" :loading="loading.write" @click="setMerchantPaymentFee">
                      设置支付费率
                    </a-button>
                    <a-button :loading="loading.write" @click="clearMerchantPaymentFee">清除</a-button>
                  </a-space>
                </a-col>
              </a-row>
              <a-row :gutter="12">
                <a-col :span="12">
                  <a-form-item label="商户提现费率(bps)">
                    <a-input-number
                      v-model:value="form.merchantWithdrawFeeRate"
                      :min="0"
                      :max="9500"
                      style="width: 100%"
                    />
                  </a-form-item>
                </a-col>
                <a-col :span="12" class="form-action-end">
                  <a-space>
                    <a-button type="primary" :loading="loading.write" @click="setMerchantWithdrawFee">
                      设置提现费率
                    </a-button>
                    <a-button :loading="loading.write" @click="clearMerchantWithdrawFee">清除</a-button>
                  </a-space>
                </a-col>
              </a-row>
            </a-form>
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
