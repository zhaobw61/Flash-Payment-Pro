import type { RouteRecordRaw } from 'vue-router';

const routes: RouteRecordRaw[] = [
  {
    meta: {
      icon: 'lucide:layout-dashboard',
      order: -1,
      title: '商户工作台',
    },
    name: 'Merchant',
    path: '/merchant',
    children: [
      {
        name: 'MerchantDashboard',
        path: '/merchant/dashboard',
        component: () => import('#/views/merchant/DashboardView.vue'),
        meta: {
          affixTab: true,
          icon: 'lucide:gauge',
          title: '仪表盘',
        },
      },
      {
        name: 'MerchantProjects',
        path: '/merchant/projects',
        component: () => import('#/views/merchant/ProjectsView.vue'),
        meta: {
          icon: 'lucide:folder-kanban',
          title: '项目管理',
        },
      },
      {
        name: 'MerchantOrders',
        path: '/merchant/orders',
        component: () => import('#/views/merchant/OrdersView.vue'),
        meta: {
          icon: 'lucide:shopping-cart',
          title: '订单管理',
        },
      },
      {
        name: 'MerchantPaymentLinks',
        path: '/merchant/payment-links',
        component: () => import('#/views/merchant/PaymentLinksView.vue'),
        meta: {
          icon: 'lucide:link',
          title: '固定收款',
        },
      },
      {
        name: 'MerchantPayments',
        path: '/merchant/payments',
        component: () => import('#/views/merchant/PaymentsView.vue'),
        meta: {
          icon: 'lucide:receipt',
          title: '支付记录',
        },
      },
      {
        name: 'MerchantWebhooks',
        path: '/merchant/webhooks',
        component: () => import('#/views/merchant/WebhookView.vue'),
        meta: {
          icon: 'lucide:send',
          title: 'Webhook',
        },
      },
    ],
  },
];

export default routes;
