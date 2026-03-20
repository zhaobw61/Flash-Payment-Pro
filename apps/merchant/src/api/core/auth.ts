import { baseRequestClient, requestClient } from '#/api/request';

export namespace AuthApi {
  export interface LoginParams {
    chain: string;
    message: string;
    signature: string;
    walletAddress: string;
  }

  export interface LoginResult {
    accessToken: string;
    merchant?: Record<string, any>;
  }

  export interface ChallengeResult {
    challenge: string;
  }

  export interface RefreshTokenResult {
    data: string;
    status: number;
  }
}

/**
 * 登录
 */
export async function loginApi(data: AuthApi.LoginParams) {
  return requestClient.post<AuthApi.LoginResult>('/auth/login', data);
}

export async function challengeApi(walletAddress: string, chain = 'tron') {
  return requestClient.post<AuthApi.ChallengeResult>('/auth/challenge', {
    chain,
    walletAddress,
  });
}

/**
 * 刷新accessToken
 */
export async function refreshTokenApi() {
  return baseRequestClient.post<AuthApi.RefreshTokenResult>('/auth/refresh', {
    withCredentials: true,
  });
}

/**
 * 退出登录
 */
export async function logoutApi() {
  return baseRequestClient.post('/auth/logout', {
    withCredentials: true,
  });
}

/**
 * 获取用户权限码
 */
export async function getAccessCodesApi() {
  return ['merchant'];
}
