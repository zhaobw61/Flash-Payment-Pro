import type { UserInfo } from '@vben/types';

/**
 * 获取用户信息
 */
export async function getUserInfoApi() {
  const walletAddress = localStorage.getItem('flash_merchant_wallet') || '';
  const merchantRaw = localStorage.getItem('flash_merchant_profile') || '{}';
  const merchant = JSON.parse(merchantRaw || '{}');
  const userInfo: UserInfo = {
    token: '',
    userId: merchant?.merchantId || walletAddress || 'merchant',
    avatar: '',
    desc: 'Flash Payment Merchant',
    homePath: '/merchant/dashboard',
    realName: walletAddress || 'Merchant',
    roles: ['merchant'],
    username: merchant?.merchantId || walletAddress || 'merchant',
  };
  return userInfo;
}
