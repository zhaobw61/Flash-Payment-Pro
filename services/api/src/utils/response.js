// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function ok(res, data = {}, message = "ok") {
  return res.json({ code: 0, message, data });
}

// 步骤1：接收并校验函数输入参数。
// 步骤2：执行核心逻辑并返回处理结果。
export function fail(res, code, message, data = {}) {
  return res.status(400).json({ code, message, data });
}
