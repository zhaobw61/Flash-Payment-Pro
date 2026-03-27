import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    name: 'MerchantDashboard',
    path: '/merchant/dashboard',
    component: () => import('#/views/merchant/DashboardView.vue'),
    meta: {
      affixTab: true,
      icon: 'mdi:view-dashboard-outline',
      order: -1,
      title: '仪表盘',
    },
  },
  {
    name: 'MerchantProjects',
    path: '/merchant/projects',
    component: () => import('#/views/merchant/ProjectsView.vue'),
    meta: {
      icon: 'mdi:folder-cog-outline',
      title: '项目管理',
    },
  },
  {
    name: 'MerchantPaymentCenter',
    path: '/merchant/payment-center',
    component: () => import('#/views/merchant/PaymentCenterView.vue'),
    meta: {
      icon: 'mdi:cash-register',
      title: '收款中心',
    },
  },
  {
    name: 'MerchantOrders',
    path: '/merchant/orders',
    component: () => import('#/views/merchant/OrdersView.vue'),
    meta: {
      icon: 'mdi:cart-outline',
      title: '订单管理',
      hideInMenu: true,
    },
  },
  {
    name: 'MerchantPaymentLinks',
    path: '/merchant/payment-links',
    component: () => import('#/views/merchant/PaymentLinksView.vue'),
    meta: {
      icon: 'mdi:qrcode-scan',
      title: '收款链接',
      hideInMenu: true,
    },
  },
  {
    name: 'MerchantPayments',
    path: '/merchant/payments',
    component: () => import('#/views/merchant/PaymentsView.vue'),
    meta: {
      icon: 'mdi:receipt-text-outline',
      title: '支付记录',
    },
  },
  {
    name: 'MerchantSettlements',
    path: '/merchant/settlements',
    component: () => import('#/views/merchant/SettlementsView.vue'),
    meta: {
      icon: 'mdi:bank-transfer-out',
      title: '提现中心',
    },
  },
  {
    name: 'MerchantReconciliation',
    path: '/merchant/reconciliation',
    component: () => import('#/views/merchant/ReconciliationView.vue'),
    meta: {
      icon: 'mdi:table-check',
      title: '对账中心',
    },
  },
];

export default routes;
