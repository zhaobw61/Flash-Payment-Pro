import { createRouter, createWebHistory } from "vue-router";
import PaymentLab from "../views/PaymentLab.vue";
import PayPage from "../views/PayPage.vue";
import FixedPayPage from "../views/FixedPayPage.vue";
import ContractLab from "../views/ContractLab.vue";
import HomePage from "../views/HomePage.vue";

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
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
