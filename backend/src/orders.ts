import { Router } from "express";
import { z } from "zod";
import { prisma } from "./db.js";
import { HttpError } from "./errors.js";
import type { Prisma } from "./generated/prisma/client.js";
import { sendOrderEvent } from "./realtime.js";
import { idParam, pageQuery, pagination, shippingFeeFor, toAmount, toTotals, withoutEmpty } from "./shared.js";
import { requireAuth } from "./tokens.js";

export const router = Router();
router.use("/orders", requireAuth);

const text = (min: number, max: number) => z.string().trim().min(min).max(max);
const orderBody = z.object({
  fullName: text(2, 60),
  address: text(5, 200),
  city: text(2, 60),
  postalCode: text(3, 12),
  phone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, "Enter a valid phone number"),
});
export const orderQuery = pageQuery.extend({
  status: z.enum(["pending", "shipped", "delivered", "cancelled"]).optional(),
});

// Runs stock changes one at a time, so two customers cannot buy the last item.
// All requests share one SQLite connection, and rolling back a transaction could also undo
// another request's write. So check everything first and only then start writing.
let queue: Promise<unknown> = Promise.resolve();
export function withStockLock<T>(work: () => Promise<T>): Promise<T> {
  const result = queue.then(work);
  queue = result.catch(() => {});
  return result;
}

export const withItems = { items: { orderBy: { id: "asc" } } } satisfies Prisma.OrderInclude;
type OrderRow = Prisma.OrderGetPayload<{ include: typeof withItems }>;

export const toOrder = (order: OrderRow) => ({
  id: order.id,
  status: order.status,
  createdAt: order.createdAt,
  items: order.items.map(({ productId, name, imageUrl, priceCents, quantity }) => ({
    productId,
    name,
    imageUrl,
    price: toAmount(priceCents),
    quantity,
    lineTotal: toAmount(priceCents * quantity),
  })),
  ...toTotals(order.subtotalCents, order.shippingFeeCents),
  shipping: {
    fullName: order.fullName,
    address: order.address,
    city: order.city,
    postalCode: order.postalCode,
    phone: order.phone,
  },
});

async function findOrder(where: { id: number; userId?: number }) {
  const order = await prisma.order.findFirst({ where, include: withItems });
  // Someone else's order is also "not found", so order numbers reveal nothing.
  if (!order) throw new HttpError(404, "NOT_FOUND", `Order ${where.id} was not found`);
  return order;
}

router.post("/orders", async (req, res) => {
  const shipping = orderBody.parse(req.body ?? {});
  const userId = res.locals.user.id;

  const order = await withStockLock(async () => {
    const cart = await prisma.cartItem.findMany({
      where: { userId },
      include: { product: true },
      orderBy: { id: "asc" },
    });
    if (cart.length === 0) throw new HttpError(400, "CART_EMPTY", "Your cart is empty");

    const short = cart.filter((item) => item.quantity > item.product.stock);
    if (short.length > 0) {
      throw new HttpError(409, "OUT_OF_STOCK", "Some items are no longer available in this quantity",
        short.map(({ product }) => ({ field: `items.${product.id}`, message: `${product.name}: ${product.stock} left` })));
    }

    const subtotalCents = cart.reduce((sum, item) => sum + item.product.priceCents * item.quantity, 0);
    const [created] = await prisma.$transaction([
      prisma.order.create({
        data: {
          ...shipping,
          userId,
          subtotalCents,
          shippingFeeCents: shippingFeeFor(subtotalCents),
          items: {
            create: cart.map(({ product, quantity }) => ({
              productId: product.id,
              name: product.name,
              imageUrl: product.imageUrl,
              priceCents: product.priceCents,
              quantity,
            })),
          },
        },
        include: withItems,
      }),
      ...cart.map(({ productId, quantity }) =>
        prisma.product.update({ where: { id: productId }, data: { stock: { decrement: quantity } } })),
      prisma.cartItem.deleteMany({ where: { id: { in: cart.map((item) => item.id) } } }),
    ]);
    return created;
  });
  sendOrderEvent("order:created", userId, order);
  res.status(201).json({ data: toOrder(order) });
});

router.get("/orders", async (req, res) => {
  const { page, limit, status } = orderQuery.parse(withoutEmpty(req.query));
  const where = { userId: res.locals.user.id, status };
  const [rows, total] = await Promise.all([
    prisma.order.findMany({ where, include: withItems, orderBy: { id: "desc" }, skip: (page - 1) * limit, take: limit }),
    prisma.order.count({ where }),
  ]);
  res.json({ data: rows.map(toOrder), pagination: pagination(page, limit, total) });
});

router.get("/orders/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json({ data: toOrder(await findOrder({ id, userId: res.locals.user.id })) });
});

// Which status can follow which
const nextStatus: Record<string, string[]> = { pending: ["shipped", "cancelled"], shipped: ["delivered"] };

export async function changeStatus(where: { id: number; userId?: number }, status: string) {
  const order = await withStockLock(async () => {
    const current = await findOrder(where);
    if (!nextStatus[current.status]?.includes(status)) {
      throw new HttpError(409, "INVALID_STATUS_CHANGE", `An order that is ${current.status} cannot become ${status}`);
    }
    const [updated] = await prisma.$transaction([
      prisma.order.update({ where: { id: where.id }, data: { status }, include: withItems }),
      // A cancelled order puts its items back in stock. updateMany skips products that were deleted.
      ...(status === "cancelled" ? current.items : []).flatMap(({ productId, quantity }) =>
        productId === null ? [] : [prisma.product.updateMany({ where: { id: productId }, data: { stock: { increment: quantity } } })]),
    ]);
    return updated;
  });
  sendOrderEvent("order:updated", order.userId, order);
  return order;
}

router.post("/orders/:id/cancel", async (req, res) => {
  const { id } = idParam.parse(req.params);
  res.json({ data: toOrder(await changeStatus({ id, userId: res.locals.user.id }, "cancelled")) });
});
