import { baseRequestClient, requestClient } from '#/api/request';

export namespace AuthApi {
  export interface LoginParams {
    username: string;
    password: string;
  }

  export interface LoginResult {
    accessToken: string;
    admin?: Record<string, any>;
  }
}

/**
 * 登录
 */
export async function loginApi(data: AuthApi.LoginParams) {
  return requestClient.post<AuthApi.LoginResult>('/admin/auth/login', data);
}

/**
 * 退出登录
 */
export async function logoutApi() {
  return baseRequestClient.post('/admin/auth/logout', { withCredentials: true });
}

/**
 * 获取用户权限码
 */
export async function getAccessCodesApi() {
  return ['admin'];
}
