import type { UserInfo } from '@vben/types';

import { requestClient } from '#/api/request';

/**
 * 获取用户信息
 */
export async function getUserInfoApi() {
  const admin = await requestClient.get('/admin/auth/me');
  const userInfo: UserInfo = {
    token: '',
    userId: admin?.adminId || 'admin',
    avatar: '',
    desc: 'Flash Payment Admin',
    homePath: '/admin/dashboard',
    realName: admin?.displayName || admin?.username || 'Admin',
    roles: ['admin'],
    username: admin?.username || 'admin',
  };
  return userInfo;
}
