import type { Recordable, UserInfo } from '@vben/types';

import { ref } from 'vue';
import { useRouter } from 'vue-router';

import { LOGIN_PATH } from '@vben/constants';
import { preferences } from '@vben/preferences';
import { resetAllStores, useAccessStore, useUserStore } from '@vben/stores';

import { notification } from 'ant-design-vue';
import { defineStore } from 'pinia';

import {
  challengeApi,
  getAccessCodesApi,
  getUserInfoApi,
  loginApi,
  logoutApi,
} from '#/api';
import { $t } from '#/locales';

function normalizeChainFamily(chain: string) {
  const family = String(chain || '').trim().toLowerCase();
  if (['eth', 'ethereum', 'bsc', 'evm'].includes(family)) return 'evm';
  return 'tron';
}

async function connectWalletByChain(chain: string) {
  const normalizedChain = String(chain || 'tron').trim() || 'tron';
  const family = normalizeChainFamily(normalizedChain);

  if (family === 'evm') {
    const ethereum = (window as any)?.ethereum;
    if (!ethereum?.request) {
      throw new Error('未检测到 EVM 钱包，请先安装 MetaMask、OKX Wallet 或 TokenPocket');
    }

    const accounts = await ethereum.request({ method: 'eth_requestAccounts' });
    const walletAddress = String(accounts?.[0] || '').trim();
    if (!walletAddress) {
      throw new Error('未检测到 EVM 钱包地址');
    }

    return {
      family,
      walletAddress,
      async signMessage(message: string) {
        const signature = await ethereum.request({
          method: 'personal_sign',
          params: [message, walletAddress],
        });
        return String(signature || '').trim();
      },
    };
  }

  const tronLink = (window as any)?.tronLink;
  const tronWeb = (window as any)?.tronWeb || tronLink?.tronWeb;
  if (tronLink?.request) {
    await tronLink.request({ method: 'tron_requestAccounts' });
  }

  const walletAddress = String(tronWeb?.defaultAddress?.base58 || '').trim();
  if (!walletAddress) {
    throw new Error('未检测到 TronLink 钱包地址');
  }

  return {
    family,
    walletAddress,
    async signMessage(message: string) {
      if (tronWeb?.trx?.signMessageV2) {
        return String(await tronWeb.trx.signMessageV2(message) || '').trim();
      }
      if (tronWeb?.trx?.sign) {
        return String(await tronWeb.trx.sign(message) || '').trim();
      }
      return '';
    },
  };
}

export const useAuthStore = defineStore('auth', () => {
  const accessStore = useAccessStore();
  const userStore = useUserStore();
  const router = useRouter();

  const loginLoading = ref(false);

  /**
   * 异步处理登录操作
   * Asynchronously handle the login process
   * @param params 登录表单数据
   */
  async function authLogin(
    _params: Recordable<any>,
    onSuccess?: () => Promise<void> | void,
  ) {
    let userInfo: null | UserInfo = null;
    try {
      loginLoading.value = true;
      const selectedChain = String(
        _params?.chain ||
          localStorage.getItem('flash_merchant_chain') ||
          import.meta.env.VITE_DEFAULT_CHAIN ||
          'tron',
      ).trim() || 'tron';
      const wallet = await connectWalletByChain(selectedChain);
      const challengeResp = await challengeApi(wallet.walletAddress, selectedChain);
      const challenge = challengeResp?.challenge;
      if (!challenge) throw new Error('challenge 获取失败');

      const signature = await wallet.signMessage(challenge);
      if (!signature) throw new Error('钱包签名失败');

      const { accessToken, merchant } = await loginApi({
        walletAddress: wallet.walletAddress,
        chain: selectedChain,
        message: challenge,
        signature,
      });

      if (accessToken) {
        accessStore.setAccessToken(accessToken);
        localStorage.setItem('flash_merchant_wallet', wallet.walletAddress);
        localStorage.setItem('flash_merchant_chain', selectedChain);
        localStorage.setItem('flash_merchant_family', wallet.family);
        localStorage.setItem(
          'flash_merchant_profile',
          JSON.stringify(merchant || {}),
        );

        const [fetchUserInfoResult, accessCodes] = await Promise.all([
          fetchUserInfo(),
          getAccessCodesApi(),
        ]);

        userInfo = fetchUserInfoResult;

        userStore.setUserInfo(userInfo);
        accessStore.setAccessCodes(accessCodes);

        if (accessStore.loginExpired) {
          accessStore.setLoginExpired(false);
        } else {
          onSuccess
            ? await onSuccess?.()
            : await router.push(
                userInfo.homePath || preferences.app.defaultHomePath,
              );
        }

        if (userInfo?.realName) {
          notification.success({
            description: `${$t('authentication.loginSuccessDesc')}:${userInfo?.realName}`,
            duration: 3,
            message: $t('authentication.loginSuccess'),
          });
        }
      }
    } finally {
      loginLoading.value = false;
    }

    return {
      userInfo,
    };
  }

  async function logout(redirect: boolean = true) {
    try {
      await logoutApi();
    } catch {
      // 不做任何处理
    }
    resetAllStores();
    accessStore.setLoginExpired(false);
    localStorage.removeItem('flash_merchant_wallet');
    localStorage.removeItem('flash_merchant_chain');
    localStorage.removeItem('flash_merchant_family');
    localStorage.removeItem('flash_merchant_profile');

    // 回登录页带上当前路由地址
    await router.replace({
      path: LOGIN_PATH,
      query: redirect
        ? {
            redirect: encodeURIComponent(router.currentRoute.value.fullPath),
          }
        : {},
    });
  }

  async function fetchUserInfo() {
    const userInfo = await getUserInfoApi();
    userStore.setUserInfo(userInfo);
    return userInfo;
  }

  function $reset() {
    loginLoading.value = false;
  }

  return {
    $reset,
    authLogin,
    fetchUserInfo,
    loginLoading,
    logout,
  };
});
