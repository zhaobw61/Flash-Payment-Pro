import { createRouter, createWebHistory } from "vue-router";
import PaymentLab from "../views/PaymentLab.vue";
import PayPage from "../views/PayPage.vue";
import FixedPayPage from "../views/FixedPayPage.vue";

const routes = [
  {
    path: "/",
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
];

const router = createRouter({
  history: createWebHistory(),
  routes,
});

export default router;
