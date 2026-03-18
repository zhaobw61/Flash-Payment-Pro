# 前端规划

> 文档状态：前端规划草案（非当前执行基线）。

## 1. 技术栈

- `Vue 3`
- `Vite`
- `JavaScript`
- `Twind CSS`
- `axios`
- `vue-router`
- `pinia`

## 2. 前端端划分

需要拆分为三个前端应用：

- 官网 `apps/web`
- 商户平台 `apps/merchant`
- 后台管理 `apps/admin`

所有前端应用必须满足：

- 响应式布局
- 移动端优先保证支付链路可用
- 视觉风格优于友商当前官网
- 动效、按钮反馈、状态提示更清晰
- 钱包连接、支付确认、回调结果具备更顺滑的交互

## 3. 官网规划

### 3.1 页面清单

- 首页
- 产品能力页
- 支持链与合约模式说明页
- 接入能力与费率说明页
- 开发者接入页
- 注册 / 登录入口页

### 3.2 核心内容

- 平台价值主张
- `Tron Nile` 首期支持说明
- 当前收款模式（shared）说明
- Webhook 与 API 接入能力
- 商户接入流程
- 支付链接与定价二维码能力
- 抽佣与费率模式说明

### 3.3 路由建议

- `/`
- `/product`
- `/pricing`
- `/developers`
- `/login`

## 4. 商户平台规划

### 4.1 核心模块

- 钱包登录
- 控制台首页
- 项目管理
- 订单管理
- 支付流水
- Webhook 管理
- API 凭证管理
- 支付链接与二维码管理
- 商户资料与安全设置

### 4.2 页面清单

- 登录页
- 控制台页
- 项目列表页
- 创建项目页
- 项目详情页
- 订单列表页
- 订单详情页
- 支付记录页
- Webhook 配置页
- 回调记录页
- API Key 管理页
- 支付链接列表页
- 创建支付链接页
- 支付链接详情页
- 账户设置页

### 4.3 权限模型

首期以商户管理员单角色为主，后续预留子账号角色：

- `merchant_admin`
- `merchant_developer`
- `merchant_viewer`

### 4.4 状态管理

建议 `pinia` 至少拆分：

- `authStore`
- `merchantStore`
- `projectStore`
- `orderStore`
- `webhookStore`
- `walletStore`
- `paymentLinkStore`

### 4.5 路由建议

- `/login`
- `/dashboard`
- `/projects`
- `/projects/create`
- `/projects/:projectId`
- `/orders`
- `/orders/:orderId`
- `/payments`
- `/webhooks`
- `/payment-links`
- `/payment-links/create`
- `/payment-links/:paymentLinkId`
- `/credentials`
- `/settings`

### 4.6 钱包连接策略

前端根据链动态展示钱包入口：

- `Tron`：`TronLink`、`TokenPocket`
- `BSC`：`MetaMask`

首期商户平台只启用：

- `TronLink`
- `TokenPocket`

集成约束：

- 前端统一封装 `TronWeb` 适配层
- 页面层不直接操作 `window.tronWeb`
- 钱包未安装、网络错误、拒签都要有明确反馈

### 4.7 支付页体验

支付页 `apps/web` 需要支持：

- 解析 `/pay` URL 参数
- 响应式展示订单金额、项目品牌、链网络、钱包入口
- 移动端优先展示打开钱包按钮
- 支付成功后自动轮询订单状态
- 支持 `redirect`
- 支持 `lang`
- 支持 `brand` 自定义视觉元素

## 5. 后台管理规划

### 5.1 核心模块

- 商户审核
- 项目审核
- 链配置
- 费率管理
- 风控与告警
- 补单与异常处理
- Webhook 运维
- 统计报表

### 5.2 页面清单

- 管理员登录页
- 工作台页
- 商户审核页
- 项目审核页
- 商户列表页
- 项目列表页
- 订单异常页
- Webhook 异常页
- 链配置页
- 费率配置页
- 系统日志页
- 报表页

### 5.3 权限角色

- `super_admin`
- `ops_admin`
- `finance_admin`
- `risk_admin`

## 6. 组件层规划

建议建立统一组件能力：

- 数据表格
- 筛选器
- 状态标签
- 钱包地址展示组件
- 交易哈希展示组件
- 时间范围筛选
- 回调状态时间线
- 钱包连接弹层
- 支付链接卡片
- 二维码预览组件
- 网络状态提示条

## 7. 前端联调要求

- 所有金额字段统一使用字符串展示和传输
- 所有状态字段使用后端枚举，不在前端自行派生业务状态
- 所有敏感配置更新操作需要二次确认
- 页面需明确区分项目、订单、支付记录三个实体
- 支付页和官网都必须为响应式
- 所有钱包连接和支付按钮在移动端必须可达

## 8. 验收标准

- 三个前端应用边界清晰
- 商户可独立完成注册、项目配置、下单管理、Webhook 管理
- 后台可完成审核、链配置、异常处理和回调运维
- 商户可独立生成支付链接与收款二维码
