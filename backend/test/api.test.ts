import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApi } from "./setup.js";

let api: Awaited<ReturnType<typeof startApi>>;
let base: string;
before(async () => {
  api = await startApi("test-api.db");
  base = api.base;
});
after(() => api?.stop());

async function get(path: string, status = 200): Promise<any> {
  const res = await fetch(base + path);
  const body = await res.json();
  assert.equal(res.status, status, `${path} -> ${JSON.stringify(body)}`);
  return body;
}

test("health", async () => {
  assert.deepEqual(await get("/api/health"), { status: "ok" });
});

test("docs page and OpenAPI file", async () => {
  const res = await fetch(`${base}/docs/`);
  assert.equal(res.status, 200);
  assert.match(await res.text(), /swagger-ui/);
  assert.equal(Object.keys((await get("/openapi.json")).paths).length, 25);
});

test("CORS allows a frontend on another origin", async () => {
  const res = await fetch(`${base}/api/health`, { headers: { Origin: "http://localhost:5173" } });
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
});

test("categories", async () => {
  const { data } = await get("/api/categories");
  assert.equal(data.length, 5);
  assert.deepEqual(data[0], { id: 4, name: "Books", slug: "books", productCount: 10 });
});

test("products: default page, newest first", async () => {
  const { data, pagination } = await get("/api/products");
  assert.deepEqual(pagination, { page: 1, limit: 10, total: 50, totalPages: 5, hasNext: true });
  assert.equal(data[0].id, 50);
  assert.equal(data[0].price, 84.5);
  assert.equal(data[0].category.slug, "sports");
  assert.equal("priceCents" in data[0], false);
});

test("products: every sort pages through all items exactly once", async () => {
  for (const sort of ["newest", "price_asc", "price_desc", "rating", "name"]) {
    const items: any[] = [];
    for (let page = 1; ; page++) {
      const body = await get(`/api/products?sort=${sort}&limit=7&page=${page}`);
      items.push(...body.data);
      if (!body.pagination.hasNext) break;
    }
    assert.equal(new Set(items.map((p) => p.id)).size, 50, sort);
    for (let i = 1; i < items.length; i++) {
      const [a, b] = [items[i - 1], items[i]];
      const ordered = {
        newest: a.createdAt >= b.createdAt, price_asc: a.price <= b.price,
        price_desc: a.price >= b.price, rating: a.rating >= b.rating, name: a.name <= b.name,
      }[sort];
      assert.ok(ordered, `${sort}: ${a.name} before ${b.name}`);
    }
  }
});

test("products: search ignores case and has an empty result", async () => {
  const { data } = await get("/api/products?search=FLUTTER");
  assert.deepEqual(data.map((p: any) => p.name), ["Flutter in Practice"]);
  const none = await get("/api/products?search=zzzz");
  assert.deepEqual(none.data, []);
  assert.deepEqual(none.pagination, { page: 1, limit: 10, total: 0, totalPages: 0, hasNext: false });
});

test("products: filters", async () => {
  const books = await get("/api/products?category=books&minPrice=20&maxPrice=39.99&limit=50");
  assert.deepEqual(books.data.map((p: any) => p.price).sort(), [21.99, 27.99, 34.99, 39.99]);
  assert.ok(books.data.every((p: any) => p.category.slug === "books"));
  const soldOut = await get("/api/products?inStock=false&limit=50");
  assert.equal(soldOut.pagination.total, 5);
  assert.ok(soldOut.data.every((p: any) => p.stock === 0));
  assert.equal((await get("/api/products?inStock=true")).pagination.total, 45);
  assert.equal((await get("/api/products?category=unknown")).pagination.total, 0);
});

test("products: empty filters are ignored, page past the end is empty", async () => {
  assert.equal((await get("/api/products?search=&category=&minPrice=&inStock=")).pagination.total, 50);
  const past = await get("/api/products?page=99");
  assert.deepEqual(past.data, []);
  assert.equal(past.pagination.hasNext, false);
});

test("products: bad values return 400 and name the field", async () => {
  const cases = {
    page: "page=0", limit: "limit=51", sort: "sort=cheap", inStock: "inStock=yes",
    maxPrice: "maxPrice=abc", minPrice: "minPrice=50&maxPrice=10", search: "search=a&search=b",
  };
  for (const [field, qs] of Object.entries(cases)) {
    const { error } = await get(`/api/products?${qs}`, 400);
    assert.equal(error.code, "VALIDATION_ERROR");
    assert.equal(error.details[0].field, field);
  }
});

test("product details", async () => {
  const { data } = await get("/api/products/1");
  assert.equal(data.name, "Wireless Headphones");
  assert.equal(data.price, 79.99);
  assert.equal((await get("/api/products/9999", 404)).error.code, "NOT_FOUND");
  assert.equal((await get("/api/products/abc", 400)).error.code, "VALIDATION_ERROR");
});

test("reviews match the product's count and average", async () => {
  for (let id = 1; id <= 50; id++) {
    const product = (await get(`/api/products/${id}`)).data;
    const { data, pagination } = await get(`/api/products/${id}/reviews?limit=50`);
    assert.equal(pagination.total, product.reviewCount);
    const average = data.length ? data.reduce((s: number, r: any) => s + r.rating, 0) / data.length : 0;
    assert.equal(product.rating, Math.round(average * 10) / 10);
  }
  const { data, pagination } = await get("/api/products/1/reviews?limit=2&page=2");
  assert.equal(data.length, 2);
  assert.equal(pagination.page, 2);
  assert.deepEqual((await get("/api/products/8/reviews")).data, []);
  await get("/api/products/9999/reviews", 404);
  await get("/api/products/1/reviews?page=0", 400);
});

test("practice mode: delay and fail", async () => {
  const start = performance.now();
  await get("/api/products?delay=400");
  assert.ok(performance.now() - start >= 390);
  for (const path of ["/api/health", "/api/categories", "/api/products", "/api/products/1", "/api/products/1/reviews"]) {
    assert.equal((await get(`${path}?fail=503`, 503)).error.code, "PRACTICE_ERROR");
  }
  await get("/api/products?fail=200", 400);
  await get("/api/products?delay=99999", 400);
});

test("unknown route returns a JSON 404", async () => {
  assert.equal((await get("/api/nope", 404)).error.code, "NOT_FOUND");
});
