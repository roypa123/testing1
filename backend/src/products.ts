import { Router } from "express";
import { z } from "zod";
import { prisma } from "./db.js";
import { HttpError } from "./errors.js";
import { Prisma } from "./generated/prisma/client.js";
import { idParam, pageQuery, pagination, toCents, toProduct, withCategory, withoutEmpty } from "./shared.js";
import { requireAuth } from "./tokens.js";

export const router = Router();

const sorts = {
  newest: { createdAt: "desc" },
  price_asc: { priceCents: "asc" },
  price_desc: { priceCents: "desc" },
  rating: { rating: "desc" },
  name: { name: "asc" },
} satisfies Record<string, Prisma.ProductOrderByWithRelationInput>;

const price = z.coerce.number().min(0).max(1_000_000).optional();

const productQuery = pageQuery
  .extend({
    search: z.string().trim().max(100).optional(),
    category: z.string().optional(),
    minPrice: price,
    maxPrice: price,
    inStock: z.enum(["true", "false"]).optional(),
    sort: z.enum(["newest", "price_asc", "price_desc", "rating", "name"]).default("newest"),
  })
  .refine((q) => q.minPrice === undefined || q.maxPrice === undefined || q.minPrice <= q.maxPrice, {
    path: ["minPrice"],
    message: "minPrice must not be greater than maxPrice",
  });

router.get("/categories", async (_req, res) => {
  const rows = await prisma.category.findMany({
    orderBy: { name: "asc" },
    include: { _count: { select: { products: true } } },
  });
  res.json({ data: rows.map(({ _count, ...c }) => ({ ...c, productCount: _count.products })) });
});

router.get("/products", async (req, res) => {
  const q = productQuery.parse(withoutEmpty(req.query));

  const where: Prisma.ProductWhereInput = {
    ...(q.search && {
      OR: [{ name: { contains: q.search } }, { description: { contains: q.search } }],
    }),
    ...(q.category && { category: { slug: q.category } }),
    priceCents: {
      gte: q.minPrice === undefined ? undefined : toCents(q.minPrice),
      lte: q.maxPrice === undefined ? undefined : toCents(q.maxPrice),
    },
    ...(q.inStock && { stock: q.inStock === "true" ? { gt: 0 } : 0 }),
  };

  const [rows, total] = await Promise.all([
    prisma.product.findMany({
      where,
      include: withCategory,
      // id breaks ties, so a product never appears on two pages
      orderBy: [sorts[q.sort], { id: "asc" }],
      skip: (q.page - 1) * q.limit,
      take: q.limit,
    }),
    prisma.product.count({ where }),
  ]);
  res.json({ data: rows.map(toProduct), pagination: pagination(q.page, q.limit, total) });
});

router.get("/products/:id", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const row = await prisma.product.findUnique({ where: { id }, include: withCategory });
  if (!row) throw new HttpError(404, "NOT_FOUND", `Product ${id} was not found`);
  res.json({ data: toProduct(row) });
});

router.get("/products/:id/reviews", async (req, res) => {
  const { id } = idParam.parse(req.params);
  const { page, limit } = pageQuery.parse(withoutEmpty(req.query));
  const product = await prisma.product.findUnique({ where: { id }, select: { id: true } });
  if (!product) throw new HttpError(404, "NOT_FOUND", `Product ${id} was not found`);

  const [data, total] = await Promise.all([
    prisma.review.findMany({
      where: { productId: id },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      skip: (page - 1) * limit,
      take: limit,
    }),
    prisma.review.count({ where: { productId: id } }),
  ]);
  res.json({ data, pagination: pagination(page, limit, total) });
});

const reviewBody = z.object({
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(3).max(1000),
});

router.post("/products/:id/reviews", requireAuth, async (req, res) => {
  const { id: productId } = idParam.parse(req.params);
  const body = reviewBody.parse(req.body ?? {});
  const product = await prisma.product.findUnique({ where: { id: productId }, select: { id: true } });
  if (!product) throw new HttpError(404, "NOT_FOUND", `Product ${productId} was not found`);

  const { id: userId, name: author } = res.locals.user;
  const review = await prisma.review.create({ data: { ...body, author, userId, productId } }).catch((err) => {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(409, "ALREADY_REVIEWED", "You have already reviewed this product");
    }
    throw err;
  });
  const { _avg, _count } = await prisma.review.aggregate({ where: { productId }, _avg: { rating: true }, _count: true });
  await prisma.product.update({
    where: { id: productId },
    data: { rating: Math.round((_avg.rating ?? 0) * 10) / 10, reviewCount: _count },
  });
  res.status(201).json({ data: review });
});
