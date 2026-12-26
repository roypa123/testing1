import { Router } from "express";
import { z } from "zod";
import { prisma } from "./db.js";
import { HttpError } from "./errors.js";
import { idParam, shippingFeeFor, toProduct, toAmount, toTotals, withCategory } from "./shared.js";
import { requireAuth } from "./tokens.js";

export const router = Router();
router.use(["/cart", "/favourites"], requireAuth);

const quantity = z.number().int().min(1).max(99);
const addBody = z.object({ productId: z.number().int().min(1).max(2_147_483_647), quantity: quantity.default(1) });
const setBody = z.object({ quantity });

async function getCart(userId: number) {
  const rows = await prisma.cartItem.findMany({
    where: { userId },
    include: { product: { include: withCategory } },
    orderBy: { id: "asc" },
  });
  const subtotal = rows.reduce((sum, row) => sum + row.product.priceCents * row.quantity, 0);
  return {
    items: rows.map((row) => ({
      product: toProduct(row.product),
      quantity: row.quantity,
      lineTotal: toAmount(row.product.priceCents * row.quantity),
    })),
    itemCount: rows.reduce((sum, row) => sum + row.quantity, 0),
    ...toTotals(subtotal, shippingFeeFor(subtotal)),
  };
}

async function findProduct(id: number) {
  const product = await prisma.product.findUnique({ where: { id } });
  if (!product) throw new HttpError(404, "NOT_FOUND", `Product ${id} was not found`);
  return product;
}

async function setQuantity(userId: number, productId: number, wanted: number) {
  const { stock, name } = await findProduct(productId);
  if (wanted > stock) {
    throw new HttpError(409, "OUT_OF_STOCK", stock === 0 ? `${name} is sold out` : `Only ${stock} of ${name} left`);
  }
  await prisma.cartItem.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId, quantity: wanted },
    update: { quantity: wanted },
  });
}

// Every cart change answers with the whole cart, so the frontend can simply replace its state.
router.get("/cart", async (_req, res) => {
  res.json({ data: await getCart(res.locals.user.id) });
});

router.post("/cart/items", async (req, res) => {
  const userId = res.locals.user.id;
  const body = addBody.parse(req.body ?? {});
  const existing = await prisma.cartItem.findUnique({
    where: { userId_productId: { userId, productId: body.productId } },
  });
  await setQuantity(userId, body.productId, (existing?.quantity ?? 0) + body.quantity);
  res.json({ data: await getCart(userId) });
});

router.put("/cart/items/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const body = setBody.parse(req.body ?? {});
  await setQuantity(res.locals.user.id, id, body.quantity);
  res.json({ data: await getCart(res.locals.user.id) });
});

router.delete("/cart/items/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  await prisma.cartItem.deleteMany({ where: { userId: res.locals.user.id, productId: id } });
  res.json({ data: await getCart(res.locals.user.id) });
});

router.delete("/cart", async (_req, res) => {
  await prisma.cartItem.deleteMany({ where: { userId: res.locals.user.id } });
  res.json({ data: await getCart(res.locals.user.id) });
});

router.get("/favourites", async (_req, res) => {
  const rows = await prisma.favourite.findMany({
    where: { userId: res.locals.user.id },
    include: { product: { include: withCategory } },
    orderBy: { id: "desc" },
  });
  res.json({ data: rows.map((row) => toProduct(row.product)) });
});

// Adding or removing twice is fine, which keeps a quickly tapped heart button safe.
router.put("/favourites/:id", async (req, res) => {
  const { id: productId } = idParam.parse(req.params);
  const userId = res.locals.user.id;
  await findProduct(productId);
  await prisma.favourite.upsert({
    where: { userId_productId: { userId, productId } },
    create: { userId, productId },
    update: {},
  });
  res.status(204).end();
});

router.delete("/favourites/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  await prisma.favourite.deleteMany({ where: { userId: res.locals.user.id, productId: id } });
  res.status(204).end();
});
