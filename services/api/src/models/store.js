const state = {
  merchants: new Map(),
  challenges: new Map(),
  projects: new Map(),
  orders: new Map(),
  paymentLinks: new Map(),
  credentials: new Map(),
};

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function getState() {
  return state;
}
