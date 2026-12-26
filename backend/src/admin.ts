import { Router } from "express";
import { z } from "zod";
import { prisma } from "./db.js";
import { HttpError } from "./errors.js";
import { changeStatus, orderQuery, toOrder, withItems, withStockLock } from "./orders.js";
import { idParam, pagination, toCents, toProduct, withCategory, withoutEmpty } from "./shared.js";
import { requireAdmin, requireAuth } from "./tokens.js";
import { readImage, saveImage } from "./uploads.js";

export const router = Router();
router.use("/admin", requireAuth, requireAdmin);

const productFields = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().min(1).max(2000),
  price: z.number().min(0.01).max(1_000_000).multipleOf(0.01),
  stock: z.number().int().min(0).max(1_000_000),
  categoryId: z.number().int().min(1),
});
const productPatch = productFields.partial().refine((b) => Object.keys(b).length > 0, "Send at least one field");
const statusBody = z.object({ status: z.enum(["shipped", "delivered", "cancelled"]) });

const DEFAULT_IMAGE = "https://picsum.photos/seed/new-product/600/600";

async function checkCategory(id: number | undefined) {
  if (id !== undefined && !(await prisma.category.findUnique({ where: { id } }))) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some values are not valid", [
      { field: "categoryId", message: "This category does not exist" },
    ]);
  }
}

async function checkProduct(id: number) {
  if (!(await prisma.product.findUnique({ where: { id } }))) {
    throw new HttpError(404, "NOT_FOUND", `Product ${id} was not found`);
  }
}

router.post("/admin/products", async (req, res) => {
  const { price, ...body } = productFields.parse(req.body ?? {});
  await checkCategory(body.categoryId);
  const product = await prisma.product.create({
    data: { ...body, priceCents: toCents(price), imageUrl: DEFAULT_IMAGE },
    include: withCategory,
  });
  res.status(201).json({ data: toProduct(product) });
});

router.patch("/admin/products/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { price, ...body } = productPatch.parse(req.body ?? {});
  await checkCategory(body.categoryId);
  const product = await withStockLock(async () => {
    await checkProduct(id);
    return prisma.product.update({
      where: { id },
      data: { ...body, priceCents: price === undefined ? undefined : toCents(price) },
      include: withCategory,
    });
  });
  res.json({ data: toProduct(product) });
});

// Orders keep their own copy of the product's name, price and image, so they are not affected.
router.delete("/admin/products/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  await withStockLock(async () => {
    await checkProduct(id);
    await prisma.product.delete({ where: { id } });
  });
  res.status(204).end();
});

// The old image file is kept, because existing orders may still show it.
router.post("/admin/products/:id/image", readImage, async (req, res) => {
  const { id } = idParam.parse(req.params);
  await checkProduct(id);
  const imageUrl = await saveImage(req);
  const product = await prisma.product.update({ where: { id }, data: { imageUrl }, include: withCategory });
  res.json({ data: toProduct(product) });
});

const withCustomer = { ...withItems, user: { select: { id: true, name: true, email: true } } } as const;

router.get("/admin/orders", async (req, res) => {
  const { page, limit, status } = orderQuery.parse(withoutEmpty(req.query));
  const where = { status };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({ where, include: withCustomer, orderBy: { id: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.order.count({ where }),
  ]);
  res.json({
    data: rows.map((row) => ({ ...toOrder(row), customer: row.user })),
    pagination: pagination(page, limit, total),
  });
});

router.get("/admin/orders/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const row = await prisma.order.findUnique({ where: { id }, include: withCustomer });
  if (!row) throw new HttpError(404, "NOT_FOUND", `Order ${id} was not found`);
  res.json({ data: { ...toOrder(row), customer: row.user } });
});

router.patch("/admin/orders/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { status } = statusBody.parse(req.body ?? {});
  const order = await changeStatus({ id }, status);
  const customer = await prisma.user.findUniqueOrThrow({
    where: { id: order.userId },
    select: { id: true, name: true, email: true },
  });
  res.json({ data: { ...toOrder(order), customer } });
});
