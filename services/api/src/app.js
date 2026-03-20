import cors from "cors";
import express from "express";
import healthRouter from "./routes/health.js";
import systemRouter from "./routes/system.js";
import tokenRouter from "./routes/tokens.js";
import authRouter from "./routes/auth.js";
import adminAuthRouter from "./routes/adminAuth.js";
import projectRouter from "./routes/projects.js";
import orderRouter from "./routes/orders.js";
import paymentLinkRouter from "./routes/paymentLinks.js";
import paymentRouter from "./routes/payments.js";
import webhookRouter from "./routes/webhooks.js";
import tronRouter from "./routes/tron.js";
import settlementRouter from "./routes/settlements.js";
import adminRouter from "./routes/admin.js";
import { requestLogger } from "./middlewares/requestLogger.js";
import { errorHandler } from "./middlewares/errorHandler.js";

const app = express();

app.use(cors());
app.use(express.json({ limit: "1mb" }));
app.use(requestLogger);

app.use(healthRouter);
app.use(systemRouter);
app.use(tokenRouter);
app.use(authRouter);
app.use(adminAuthRouter);
app.use(projectRouter);
app.use(orderRouter);
app.use(paymentLinkRouter);
app.use(paymentRouter);
app.use(webhookRouter);
app.use(tronRouter);
app.use(settlementRouter);
app.use(adminRouter);

app.use(errorHandler);

export default app;
