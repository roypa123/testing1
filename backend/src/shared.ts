import { z } from "zod";
import type { Prisma } from "./generated/prisma/client.js";

export const pageQuery = z.object({
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(10),
});

export const idParam = z.object({ id: z.coerce.number().int().min(1).max(2_147_483_647) });

// Frontends often send empty filters (?search=&category=). Treat them as not set.
export const withoutEmpty = (query: object) =>
  Object.fromEntries(Object.entries(query).filter(([, value]) => value !== ""));

export const pagination = (page: number, limit: number, total: number) => ({
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
  hasNext: page * limit < total,
});

export const toCents = (amount: number) => Math.round(amount * 100);
export const toAmount = (cents: number) => cents / 100;

export const withCategory = { category: true } as const;
type ProductRow = Prisma.ProductGetPayload<{ include: typeof withCategory }>;

export const toProduct = ({ priceCents, categoryId: _, ...rest }: ProductRow) => ({
  ...rest,
  price: toAmount(priceCents),
});

// Shipping costs 4.99 and is free from 50.00.
export const shippingFeeFor = (subtotalCents: number) => (subtotalCents === 0 || subtotalCents >= 5000 ? 0 : 499);

export const toTotals = (subtotalCents: number, shippingFeeCents: number) => ({
  subtotal: toAmount(subtotalCents),
  shippingFee: toAmount(shippingFeeCents),
  total: toAmount(subtotalCents + shippingFeeCents),
});
