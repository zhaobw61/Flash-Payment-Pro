import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    name: 'AdminDashboard',
    path: '/admin/dashboard',
    component: () => import('#/views/admin/DashboardView.vue'),
    meta: {
      affixTab: true,
      icon: 'mdi:view-dashboard-outline',
      order: -1,
      title: '平台概览',
    },
  },
  {
    name: 'AdminMerchants',
    path: '/admin/merchants',
    component: () => import('#/views/admin/MerchantsView.vue'),
    meta: {
      icon: 'mdi:store-outline',
      title: '商户管理',
    },
  },
  {
    name: 'AdminProjects',
    path: '/admin/projects',
    component: () => import('#/views/admin/ProjectsView.vue'),
    meta: {
      icon: 'mdi:folder-cog-outline',
      title: '项目管理',
    },
  },
  {
    name: 'AdminPaymentCenter',
    path: '/admin/payment-center',
    component: () => import('#/views/admin/PaymentCenterView.vue'),
    meta: {
      icon: 'mdi:cash-register',
      title: '收款中心',
    },
  },
  {
    name: 'AdminOrders',
    path: '/admin/orders',
    component: () => import('#/views/admin/OrdersView.vue'),
    meta: {
      icon: 'mdi:cart-outline',
      title: '订单管理',
      hideInMenu: true,
    },
  },
  {
    name: 'AdminPaymentLinks',
    path: '/admin/payment-links',
    component: () => import('#/views/admin/PaymentLinksView.vue'),
    meta: {
      icon: 'mdi:qrcode',
      title: '收款码管理',
      hideInMenu: true,
    },
  },
  {
    name: 'AdminPayments',
    path: '/admin/payments',
    component: () => import('#/views/admin/PaymentsView.vue'),
    meta: {
      icon: 'mdi:receipt-text-outline',
      title: '支付记录',
    },
  },
  {
    name: 'AdminWithdrawals',
    path: '/admin/withdrawals',
    component: () => import('#/views/admin/WithdrawalsView.vue'),
    meta: {
      icon: 'mdi:bank-transfer-out',
      title: '提现记录',
    },
  },
  {
    name: 'AdminWebhooks',
    path: '/admin/webhooks',
    component: () => import('#/views/admin/WebhookDeliveriesView.vue'),
    meta: {
      icon: 'mdi:webhook',
      title: '回调投递',
    },
  },
  {
    name: 'AdminScanner',
    path: '/admin/scanner',
    component: () => import('#/views/admin/ScannerBatchesView.vue'),
    meta: {
      icon: 'mdi:radar',
      title: '扫块审计',
    },
  },
  {
    name: 'AdminTokens',
    path: '/admin/tokens',
    component: () => import('#/views/admin/TokenOptionsView.vue'),
    meta: {
      icon: 'mdi:currency-usd-circle-outline',
      title: '代币管理',
    },
  },
  {
    name: 'AdminPlatformSupport',
    path: '/admin/platform-support',
    component: () => import('#/views/admin/PlatformSupportView.vue'),
    meta: {
      icon: 'mdi:lifebuoy',
      title: '平台联系配置',
    },
  },
  {
    name: 'AdminAuditLogs',
    path: '/admin/audit-logs',
    component: () => import('#/views/admin/AuditLogsView.vue'),
    meta: {
      icon: 'mdi:history',
      title: '操作审计',
    },
  },
  {
    name: 'AdminContractConsole',
    path: '/admin/contract-console',
    component: () => import('#/views/admin/ContractConsoleView.vue'),
    meta: {
      icon: 'mdi:shield-crown-outline',
      title: '合约管理',
    },
  },
];

export default routes;
