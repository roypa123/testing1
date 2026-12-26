import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startApi } from "./setup.js";

let api: Awaited<ReturnType<typeof startApi>>;
before(async () => { api = await startApi("test-shop.db"); });
after(() => api?.stop());

const shipping = { fullName: "Test User", address: "12 Main Street", city: "Springfield", postalCode: "12345", phone: "+1 555-0100" };

async function request(method: string, path: string, body?: unknown, token?: string) {
  const res = await fetch(`${api.base}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  return { status: res.status, body: (text ? JSON.parse(text) : undefined) as any };
}

let count = 0;
async function newUser() {
  const { body } = await request("POST", "/auth/register", { name: "Test User", email: `u${++count}@example.com`, password: "secret-pass" });
  return async (method: string, path: string, status: number, data?: unknown) => {
    const res = await request(method, path, data, body.data.accessToken);
    assert.equal(res.status, status, `${method} ${path} -> ${JSON.stringify(res.body)}`);
    return res.body;
  };
}
const stockOf = async (id: number) => (await request("GET", `/products/${id}`)).body.data.stock;

test("every endpoint needs login", async () => {
  for (const [method, path] of [
    ["GET", "/cart"], ["DELETE", "/cart"], ["POST", "/cart/items"], ["PUT", "/cart/items/1"], ["DELETE", "/cart/items/1"],
    ["GET", "/favourites"], ["PUT", "/favourites/1"], ["DELETE", "/favourites/1"],
    ["GET", "/orders"], ["POST", "/orders"], ["GET", "/orders/1"], ["POST", "/orders/1/cancel"],
  ] as const) assert.equal((await request(method, path)).status, 401, `${method} ${path}`);
  assert.equal((await request("GET", "/nope")).status, 404);
});

test("cart: add, add again, set, remove, clear, totals", async () => {
  const call = await newUser();
  const empty = { items: [], itemCount: 0, subtotal: 0, shippingFee: 0, total: 0 };
  assert.deepEqual((await call("GET", "/cart", 200)).data, empty);

  let cart = (await call("POST", "/cart/items", 200, { productId: 5 })).data; // 24.99
  assert.deepEqual([cart.subtotal, cart.shippingFee, cart.total], [24.99, 4.99, 29.98]);
  cart = (await call("POST", "/cart/items", 200, { productId: 5, quantity: 2 })).data;
  assert.equal(cart.items.length, 1);
  assert.deepEqual([cart.itemCount, cart.subtotal, cart.shippingFee, cart.total], [3, 74.97, 0, 74.97]);
  assert.equal(cart.items[0].lineTotal, 74.97);
  assert.equal(cart.items[0].product.category.slug, "electronics");

  cart = (await call("PUT", "/cart/items/10", 200, { quantity: 4 })).data;
  assert.equal(cart.itemCount, 7);
  cart = (await call("DELETE", "/cart/items/5", 200)).data;
  assert.deepEqual(cart.items.map((i: any) => i.product.id), [10]);
  await call("DELETE", "/cart/items/5", 200);
  assert.deepEqual((await call("DELETE", "/cart", 200)).data, empty);
});

test("cart: stock limits and bad values", async () => {
  const call = await newUser();
  assert.equal((await call("POST", "/cart/items", 409, { productId: 6 })).error.code, "OUT_OF_STOCK");
  await call("PUT", "/cart/items/7", 200, { quantity: 7 });
  assert.match((await call("POST", "/cart/items", 409, { productId: 7 })).error.message, /Only 7/);
  await call("POST", "/cart/items", 404, { productId: 9999 });
  for (const quantity of [0, -1, 1.5, 100, "2"]) await call("PUT", "/cart/items/1", 400, { quantity });
  await call("POST", "/cart/items", 400);
});

test("favourites: add, repeat, list, remove", async () => {
  const call = await newUser();
  assert.deepEqual((await call("GET", "/favourites", 200)).data, []);
  for (const id of [3, 9, 3]) await call("PUT", `/favourites/${id}`, 204);
  const { data } = await call("GET", "/favourites", 200);
  assert.deepEqual(data.map((p: any) => p.id), [9, 3]);
  assert.equal(data[1].price, 149);
  await call("DELETE", "/favourites/3", 204);
  await call("DELETE", "/favourites/3", 204);
  assert.equal((await call("GET", "/favourites", 200)).data.length, 1);
  await call("PUT", "/favourites/9999", 404);
});

test("order: checkout, read, cancel, and stock follows", async () => {
  const call = await newUser();
  assert.equal((await call("POST", "/orders", 400, shipping)).error.code, "CART_EMPTY");
  const before = await stockOf(22);
  await call("POST", "/cart/items", 200, { productId: 22, quantity: 1 }); // 24.99
  const { error } = await call("POST", "/orders", 400, { ...shipping, city: "", phone: "abc" });
  assert.deepEqual(error.details.map((d: any) => d.field).sort(), ["city", "phone"]);

  const { data: order } = await call("POST", "/orders", 201, shipping);
  assert.equal(order.status, "pending");
  assert.deepEqual([order.subtotal, order.shippingFee, order.total], [24.99, 4.99, 29.98]);
  assert.deepEqual(order.shipping, shipping);
  assert.equal(order.items[0].name, "Ceramic Mug Set");
  assert.equal(await stockOf(22), before - 1);
  assert.equal((await call("GET", "/cart", 200)).data.itemCount, 0);
  assert.deepEqual((await call("GET", `/orders/${order.id}`, 200)).data, order);

  assert.equal((await call("POST", `/orders/${order.id}/cancel`, 200)).data.status, "cancelled");
  assert.equal(await stockOf(22), before);
  assert.equal((await call("POST", `/orders/${order.id}/cancel`, 409)).error.code, "INVALID_STATUS_CHANGE");
  assert.equal(await stockOf(22), before);
});

test("orders are private", async () => {
  const [owner, other] = [await newUser(), await newUser()];
  await owner("POST", "/cart/items", 200, { productId: 1 });
  const { id } = (await owner("POST", "/orders", 201, shipping)).data;
  await other("GET", `/orders/${id}`, 404);
  await other("POST", `/orders/${id}/cancel`, 404);
  assert.equal((await other("GET", "/orders", 200)).pagination.total, 0);
});

test("an order keeps its price when the product changes", async () => {
  const call = await newUser();
  await call("POST", "/cart/items", 200, { productId: 30 });
  const { id } = (await call("POST", "/orders", 201, shipping)).data;
  await api.prisma.product.update({ where: { id: 30 }, data: { priceCents: 1, name: "Changed" } });
  const { data } = await call("GET", `/orders/${id}`, 200);
  assert.equal(data.items[0].name, "Storage Basket");
  assert.equal(data.items[0].price, 16.5);
});

test("double-tapping checkout makes only one order", async () => {
  const call = await newUser();
  await call("POST", "/cart/items", 200, { productId: 2 });
  const res = await Promise.allSettled([call("POST", "/orders", 201, shipping), call("POST", "/orders", 201, shipping)]);
  assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal((await call("GET", "/orders", 200)).pagination.total, 1);
});

test("two customers cannot both buy the last item", async () => {
  await api.prisma.product.update({ where: { id: 18 }, data: { stock: 1 } });
  const users = [await newUser(), await newUser()];
  for (const call of users) await call("POST", "/cart/items", 200, { productId: 18 });
  const res = await Promise.allSettled(users.map((call) => call("POST", "/orders", 201, shipping)));
  const lost = res.findIndex((r) => r.status === "rejected");
  assert.equal(res.filter((r) => r.status === "fulfilled").length, 1);
  assert.equal(await stockOf(18), 0);
  const { error } = await users[lost]!("POST", "/orders", 409, shipping);
  assert.equal(error.code, "OUT_OF_STOCK");
  assert.equal(error.details[0].field, "items.18");
  assert.equal((await users[lost]!("GET", "/cart", 200)).data.itemCount, 1, "a failed checkout keeps the cart");
});

test("demo account has sample cart, favourites and one order per status", async () => {
  const { body } = await request("POST", "/auth/login", { email: "demo@example.com", password: "password123" });
  const token = body.data.accessToken;
  const get = async (path: string) => (await request("GET", path, undefined, token)).body;
  assert.equal((await get("/cart")).data.items.length, 2);
  assert.equal((await get("/favourites")).data.length, 4);
  const page = await get("/orders?limit=3");
  assert.deepEqual([page.data.length, page.pagination.total, page.pagination.hasNext], [3, 4, true]);
  for (const status of ["pending", "shipped", "delivered", "cancelled"]) {
    const { data } = await get(`/orders?status=${status}`);
    assert.deepEqual(data.map((o: any) => o.status), [status]);
    const o = data[0];
    const sum = o.items.reduce((s: number, i: any) => s + i.lineTotal, 0);
    assert.ok(Math.abs(sum - o.subtotal) < 0.001 && Math.abs(o.subtotal + o.shippingFee - o.total) < 0.001);
  }
  assert.equal((await request("GET", "/orders?status=lost", undefined, token)).status, 400);
});
