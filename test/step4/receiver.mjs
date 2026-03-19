import crypto from "crypto";
import http from "http";
import config from "./config.js";

const SECRET = config.webhookSecret;
const PORT = Number(config.receiverPort || 8787);
const PATHNAME = config.receiverPath || "/hook";

function hmac(message) {
  return crypto.createHmac("sha256", SECRET).update(message).digest("hex");
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "content-type": "application/json; charset=utf-8",
    "content-length": Buffer.byteLength(body),
  });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method !== "POST" || req.url !== PATHNAME) {
    return sendJson(res, 404, { ok: false, message: "not found" });
  }

  const chunks = [];
  req.on("data", (chunk) => chunks.push(chunk));
  req.on("end", () => {
    const rawBody = Buffer.concat(chunks).toString("utf8");
    const timestamp = req.headers["x-flash-payment-timestamp"] || "";
    const signature = req.headers["x-flash-payment-signature"] || "";
    const deliveryId = req.headers["x-flash-payment-delivery-id"] || "";
    const eventType = req.headers["x-flash-payment-event"] || "";

    const expected = hmac(`${timestamp}.${rawBody}`);
    const signatureText = String(signature || "");
    const signatureOk =
      expected.length === signatureText.length &&
      expected.length > 0 &&
      crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(signatureText));

    console.log("[step4.receiver]", {
      deliveryId,
      eventType,
      timestamp,
      signatureOk,
      body: rawBody,
    });

    if (!signatureOk) {
      return sendJson(res, 401, { ok: false, message: "invalid signature" });
    }
    return sendJson(res, 200, { ok: true });
  });
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(
    `[step4.receiver] listening on http://127.0.0.1:${PORT}${PATHNAME} secret=${SECRET}`,
  );
});
