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
      const tronLink = (window as any)?.tronLink;
      const tronWeb = (window as any)?.tronWeb || tronLink?.tronWeb;
      if (tronLink?.request) {
        await tronLink.request({ method: 'tron_requestAccounts' });
      }

      const walletAddress = tronWeb?.defaultAddress?.base58;
      if (!walletAddress) {
        throw new Error('未检测到 TronLink 钱包地址');
      }

      const challengeResp = await challengeApi(walletAddress, 'tron');
      const challenge = challengeResp?.challenge;
      if (!challenge) throw new Error('challenge 获取失败');

      let signature = '';
      if (tronWeb?.trx?.signMessageV2) {
        signature = await tronWeb.trx.signMessageV2(challenge);
      } else if (tronWeb?.trx?.sign) {
        signature = await tronWeb.trx.sign(challenge);
      }
      if (!signature) throw new Error('钱包签名失败');

      const { accessToken, merchant } = await loginApi({
        walletAddress,
        chain: 'tron',
        message: challenge,
        signature,
      });

      if (accessToken) {
        accessStore.setAccessToken(accessToken);
        localStorage.setItem('flash_merchant_wallet', walletAddress);
        localStorage.setItem('flash_merchant_chain', 'tron');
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
