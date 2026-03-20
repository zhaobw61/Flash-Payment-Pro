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
  listProjects() {
    return requestClient.get('/projects');
  },
  createProject(payload: {
    chain: string;
    mode: string;
    name: string;
    network: string;
  }) {
    return requestClient.post('/projects', payload);
  },
  disableProject(projectId: string) {
    return requestClient.post(`/projects/${projectId}/disable`);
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
  disablePaymentLink(paymentLinkId: string) {
    return requestClient.post(`/payment-links/${paymentLinkId}/disable`);
  },
  listPayments(params?: Record<string, any>) {
    return requestClient.get('/payments', { params });
  },
  getWebhook(projectId: string) {
    return requestClient.get(`/projects/${projectId}/webhook`);
  },
  upsertWebhook(projectId: string, payload: Record<string, any>, hasExisting: boolean) {
    if (hasExisting) return requestClient.patch(`/projects/${projectId}/webhook`, payload);
    return requestClient.post(`/projects/${projectId}/webhook`, payload);
  },
  listDeliveries(projectId: string) {
    return requestClient.get(`/projects/${projectId}/webhook/deliveries`);
  },
  retryDelivery(projectId: string, deliveryId: string) {
    return requestClient.post(`/projects/${projectId}/webhook/deliveries/${deliveryId}/retry`);
  },
  getListenerStatus() {
    return requestClient.get('/tron/listener/status');
  },
};
