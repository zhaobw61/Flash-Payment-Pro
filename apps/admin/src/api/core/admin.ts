import { requestClient } from '#/api/request';

export const adminApi = {
  getScannerRuntime() {
    return requestClient.get('/system/scanner-runtime');
  },
  listChainNetworks(params?: Record<string, any>) {
    return requestClient.get('/system/chains', { params });
  },
  listChainContracts(params?: Record<string, any>) {
    return requestClient.get('/system/contracts', { params });
  },
  getDashboardOverview() {
    return requestClient.get('/admin/dashboard/overview');
  },
  listMerchants(params?: Record<string, any>) {
    return requestClient.get('/admin/merchants', { params });
  },
  getMerchantDetail(merchantId: string) {
    return requestClient.get(`/admin/merchants/${merchantId}`);
  },
  updateMerchantProjectLimit(merchantId: string, projectLimit: number) {
    return requestClient.request(`/admin/merchants/${merchantId}/project-limit`, {
      method: 'PATCH',
      data: { projectLimit },
    });
  },
  updateMerchantTier(merchantId: string, tier: 'normal' | 'vip') {
    return requestClient.request(`/admin/merchants/${merchantId}/tier`, {
      method: 'PATCH',
      data: { tier },
    });
  },
  resetMerchantCreateRate(merchantId: string) {
    return requestClient.post(`/admin/merchants/${merchantId}/reset-create-rate`);
  },
  enableMerchant(merchantId: string) {
    return requestClient.post(`/admin/merchants/${merchantId}/enable`);
  },
  disableMerchant(merchantId: string) {
    return requestClient.post(`/admin/merchants/${merchantId}/disable`);
  },
  listProjects(params?: Record<string, any>) {
    return requestClient.get('/admin/projects', { params });
  },
  listPaymentLinks(params?: Record<string, any>) {
    return requestClient.get('/admin/payment-links', { params });
  },
  enableProject(projectId: string) {
    return requestClient.post(`/admin/projects/${projectId}/enable`);
  },
  disableProject(projectId: string) {
    return requestClient.post(`/admin/projects/${projectId}/disable`);
  },
  enablePaymentLink(paymentLinkId: string) {
    return requestClient.post(`/admin/payment-links/${paymentLinkId}/enable`);
  },
  disablePaymentLink(paymentLinkId: string) {
    return requestClient.post(`/admin/payment-links/${paymentLinkId}/disable`);
  },
  listOrders(params?: Record<string, any>) {
    return requestClient.get('/admin/orders', { params });
  },
  listPayments(params?: Record<string, any>) {
    return requestClient.get('/admin/payments', { params });
  },
  getPlatformSupport() {
    return requestClient.get('/admin/system/support');
  },
  listAdminChainNetworks(params?: Record<string, any>) {
    return requestClient.get('/admin/system/networks', { params });
  },
  upsertAdminChainNetwork(data: Record<string, any>) {
    return requestClient.request('/admin/system/networks', {
      method: 'PATCH',
      data,
    });
  },
  listAdminChainContracts(params?: Record<string, any>) {
    return requestClient.get('/admin/system/contracts', { params });
  },
  upsertAdminChainContract(data: Record<string, any>) {
    return requestClient.request('/admin/system/contracts', {
      method: 'PATCH',
      data,
    });
  },
  updatePlatformSupport(data: Record<string, any>) {
    return requestClient.request('/admin/system/support', {
      method: 'PATCH',
      data,
    });
  },
  listWithdrawals(params?: Record<string, any>) {
    return requestClient.get('/admin/settlements/withdrawals', { params });
  },
  createAdminSettlementWithdrawal(data: Record<string, any>) {
    return requestClient.post('/admin/settlements/withdrawals', data);
  },
  listWebhookDeliveries(params?: Record<string, any>) {
    return requestClient.get('/admin/webhook-deliveries', { params });
  },
  retryWebhookDelivery(deliveryId: string) {
    return requestClient.post(`/admin/webhook-deliveries/${deliveryId}/retry`);
  },
  listScannerBatches(params?: Record<string, any>) {
    return requestClient.get('/admin/scanner/batches', { params });
  },
  listTokenOptions(params?: Record<string, any>) {
    return requestClient.get('/admin/tokens', { params });
  },
  updateTokenOption(code: string, data: Record<string, any>) {
    return requestClient.request(`/admin/tokens/${code}`, {
      method: 'PATCH',
      data,
    });
  },
  listAuditLogs(params?: Record<string, any>) {
    return requestClient.get('/admin/audit-logs', { params });
  },
};
