import { createRouter, createWebHistory } from "vue-router";
import PaymentLab from "../views/PaymentLab.vue";
import PayPage from "../views/PayPage.vue";
import FixedPayPage from "../views/FixedPayPage.vue";
import ContractLab from "../views/ContractLab.vue";
import HomePage from "../views/HomePage.vue";
import DeveloperDocsPage from "../views/DeveloperDocsPage.vue";
import DebugCenterPage from "../views/DebugCenterPage.vue";
import PaymentHistoryPage from "../views/PaymentHistoryPage.vue";

const routes = [
  {
    path: "/",
    name: "home",
    component: HomePage,
  },
  {
    path: "/payment-lab",
    name: "payment-lab",
    component: PaymentLab,
  },
  {
    path: "/pay",
    name: "pay",
    component: PayPage,
  },
  {
    path: "/fixed-pay/:paymentLinkId",
    name: "fixed-pay",
    component: FixedPayPage,
  },
  {
    path: "/contract-lab",
    name: "contract-lab",
    component: ContractLab,
  },
  {
    path: "/docs-center",
    name: "docs-center",
    component: DeveloperDocsPage,
  },
  {
    path: "/payment-history",
    name: "payment-history",
    component: PaymentHistoryPage,
  },
  {
    path: "/debug-center",
    name: "debug-center",
    component: DebugCenterPage,
  },
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior(to) {
    if (to.hash) {
      return {
        el: to.hash,
        top: 96,
        behavior: "smooth",
      };
    }
    return { top: 0 };
  },
});

export default router;
