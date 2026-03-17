const BASE_URL = process.env.BASE_URL || "http://127.0.0.1:3000";
const headers = {
  "content-type": "application/json",
  "x-merchant-wallet": "TMerchantDemo001",
  "x-merchant-tier": "vip",
};

async function call(path, options = {}) {
  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method || "GET",
    headers: {
      ...headers,
      ...(options.headers || {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const json = await response.json();
  if (!response.ok || json.code !== 0) {
    throw new Error(`${path} failed: ${JSON.stringify(json)}`);
  }
  return json.data;
}

async function run() {
  console.log("1) create project");
  const project = await call("/api/projects", {
    method: "POST",
    body: {
      name: "Demo Project",
      mode: "dedicated",
      brandName: "Flash Demo",
      webhookUrl: "https://merchant.example/webhook",
    },
  });

  console.log("2) create credential");
  await call(`/api/projects/${project.projectId}/credentials`, { method: "POST" });

  console.log("3) create order");
  const order = await call("/api/orders", {
    method: "POST",
    body: {
      projectId: project.projectId,
      merchantOrderNo: "ORDER-001",
      amount: "0.01",
      redirect: "https://merchant.example/success",
    },
  });

  console.log("4) configure webhook");
  await call(`/api/projects/${project.projectId}/webhook`, {
    method: "POST",
    body: {
      url: "https://merchant.example/webhook",
      secret: "demo_secret",
      enabled: true,
    },
  });

  console.log("5) confirm order (simulate listener)");
  const status = await call(`/api/orders/${order.orderId}/status`);

  console.log("6) deploy dedicated contract");
  const deploy = await call(`/api/projects/${project.projectId}/deploy-contract`, {
    method: "POST",
  });

  console.log("7) list webhook deliveries");
  const deliveries = await call(`/api/projects/${project.projectId}/webhook/deliveries`);

  console.log(
    JSON.stringify(
      {
        projectId: project.projectId,
        orderId: order.orderId,
        paymentStatus: status.status,
        deployedContract: deploy.contractAddress,
        webhookDeliveries: deliveries.items.length,
      },
      null,
      2,
    ),
  );
}

run().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
