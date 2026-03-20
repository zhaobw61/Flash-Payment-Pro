import { requestClient } from '#/api/request';

export const adminApi = {
  getTronConfig() {
    return requestClient.get('/tron/config');
  },
  getDashboardOverview() {
    return requestClient.get('/admin/dashboard/overview');
  },
  listMerchants(params?: Record<string, any>) {
    return requestClient.get('/admin/merchants', { params });
  },
  updateMerchantProjectLimit(merchantId: string, projectLimit: number) {
    return requestClient.request(`/admin/merchants/${merchantId}/project-limit`, {
      method: 'PATCH',
      data: { projectLimit },
    });
  },
  listProjects(params?: Record<string, any>) {
    return requestClient.get('/admin/projects', { params });
  },
  enableProject(projectId: string) {
    return requestClient.post(`/admin/projects/${projectId}/enable`);
  },
  disableProject(projectId: string) {
    return requestClient.post(`/admin/projects/${projectId}/disable`);
  },
  listOrders(params?: Record<string, any>) {
    return requestClient.get('/admin/orders', { params });
  },
  listPayments(params?: Record<string, any>) {
    return requestClient.get('/admin/payments', { params });
  },
  listWithdrawals(params?: Record<string, any>) {
    return requestClient.get('/admin/settlements/withdrawals', { params });
  },
  listWebhookDeliveries(params?: Record<string, any>) {
    return requestClient.get('/admin/webhook-deliveries', { params });
  },
  listScannerBatches(params?: Record<string, any>) {
    return requestClient.get('/admin/scanner/batches', { params });
  },
};
