import cors from "cors";
import express from "express";
import swaggerUi from "swagger-ui-express";
import { router as admin } from "./admin.js";
import { router as auth } from "./auth.js";
import { router as cart } from "./cart.js";
import { errorHandler, notFound } from "./errors.js";
import { openapi } from "./openapi.js";
import { router as orders } from "./orders.js";
import { practiceMode } from "./practice.js";
import { router as products } from "./products.js";
import { fullImageUrls, uploadDir } from "./uploads.js";

export const app = express();

app.use(cors()); // allows any frontend origin: fine for practice, restrict it in production

app.get("/", (_req, res) => res.redirect("/docs"));
app.get("/openapi.json", (_req, res) => {
  res.json(openapi);
});
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi, { swaggerOptions: { persistAuthorization: true } }));

app.use("/uploads", express.static(uploadDir));

app.use("/api", practiceMode, fullImageUrls);
app.use(express.json({ limit: "100kb" }));
app.get("/api/health", (_req, res) => {
  res.json({ status: "ok" });
});
app.use("/api", products);
app.use("/api", auth);
app.use("/api", cart);
app.use("/api", orders);
app.use("/api", admin);

app.use(notFound);
app.use(errorHandler);
