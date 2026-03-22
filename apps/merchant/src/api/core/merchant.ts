import { requestClient } from '#/api/request';

export const merchantApi = {
  challenge(walletAddress: string, chain = 'tron') {
    return requestClient.post('/auth/challenge', { walletAddress, chain });
  },
  login(payload: {
    walletAddress: string;
    chain: string;
    message: string;
    signature: string;
  }) {
    return requestClient.post('/auth/login', payload);
  },
  listProjects(params?: Record<string, any>) {
    return requestClient.get('/projects', { params });
  },
  createProject(payload: {
    chain: string;
    mode: string;
    name: string;
    network: string;
    brandName?: string;
    recipientAddress?: string;
    supportEmail?: string;
    supportTelegram?: string;
  }) {
    return requestClient.post('/projects', payload);
  },
  updateProject(projectId: string, payload: Record<string, any>) {
    return requestClient.request(`/projects/${projectId}`, {
      method: 'PATCH',
      data: payload,
    });
  },
  disableProject(projectId: string) {
    return requestClient.post(`/projects/${projectId}/disable`);
  },
  enableProject(projectId: string) {
    return requestClient.post(`/projects/${projectId}/enable`);
  },
  createCredential(projectId: string) {
    return requestClient.post(`/projects/${projectId}/credentials`);
  },
  rotateCredential(projectId: string) {
    return requestClient.post(`/projects/${projectId}/credentials/rotate`);
  },
  credentialStatus(projectId: string) {
    return requestClient.get(`/projects/${projectId}/credentials`);
  },
  listOrders(params?: Record<string, any>) {
    return requestClient.get('/orders', { params });
  },
  createOrder(payload: Record<string, any>) {
    return requestClient.post('/orders', payload);
  },
  getOrderStatus(orderId: string) {
    return requestClient.get(`/orders/${orderId}/status`);
  },
  listPaymentLinks(params?: Record<string, any>) {
    return requestClient.get('/payment-links', { params });
  },
  createPaymentLink(payload: Record<string, any>) {
    return requestClient.post('/payment-links', payload);
  },
  updatePaymentLink(paymentLinkId: string, payload: Record<string, any>) {
    return requestClient.request(`/payment-links/${paymentLinkId}`, {
      method: 'PATCH',
      data: payload,
    });
  },
  disablePaymentLink(paymentLinkId: string) {
    return requestClient.post(`/payment-links/${paymentLinkId}/disable`);
  },
  enablePaymentLink(paymentLinkId: string) {
    return requestClient.post(`/payment-links/${paymentLinkId}/enable`);
  },
  listPayments(params?: Record<string, any>) {
    return requestClient.get('/payments', { params });
  },
  listChainNetworks(params?: Record<string, any>) {
    return requestClient.get('/system/chains', { params });
  },
  getScannerRuntime(params?: Record<string, any>) {
    return requestClient.get('/system/scanner-runtime', { params });
  },
  getSystemTokens(params?: Record<string, any>) {
    return requestClient.get('/system/tokens', { params });
  },
  getSystemSupport() {
    return requestClient.get('/system/support');
  },
  getWebhook(projectId: string) {
    return requestClient.get(`/projects/${projectId}/webhook`);
  },
  upsertWebhook(projectId: string, payload: Record<string, any>) {
    return requestClient.post(`/projects/${projectId}/webhook`, payload);
  },
  listDeliveries(projectId: string, params?: Record<string, any>) {
    return requestClient.get(`/projects/${projectId}/webhook/deliveries`, { params });
  },
  retryDelivery(projectId: string, deliveryId: string) {
    return requestClient.post(`/projects/${projectId}/webhook/deliveries/${deliveryId}/retry`);
  },
  testWebhook(projectId: string) {
    return requestClient.post(`/projects/${projectId}/webhook/test`);
  },
  getSettlementBalances(params?: Record<string, any>) {
    return requestClient.get('/settlements/balances', { params });
  },
  createSettlementWithdraw(payload: Record<string, any>) {
    return requestClient.post('/settlements/withdraw', payload);
  },
  listSettlementWithdrawals(params?: Record<string, any>) {
    return requestClient.get('/settlements/withdrawals', { params });
  },
  getDailyReconciliation(params?: Record<string, any>) {
    return requestClient.get('/reconciliation/daily', { params });
  },
};
