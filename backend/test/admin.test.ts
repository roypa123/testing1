import assert from "node:assert/strict";
import { existsSync, readdirSync } from "node:fs";
import { after, before, test } from "node:test";
import { io as connect, type Socket } from "socket.io-client";
import { startApi } from "./setup.js";

let api: Awaited<ReturnType<typeof startApi>>;
type Call = (method: string, path: string, status: number, body?: unknown) => Promise<any>;
let admin: Call & { token: string };
before(async () => {
  api = await startApi("test-admin.db");
  admin = await session("/auth/login", { email: "admin@example.com", password: "password123" });
});
after(() => api?.stop());

async function session(path: string, account: object): Promise<Call & { token: string }> {
  const make = (token?: string): Call => async (method, path, status, body) => {
    const form = body instanceof FormData;
    const res = await fetch(`${api.base}/api${path}`, {
      method,
      headers: { ...(!form && { "Content-Type": "application/json" }), ...(token && { Authorization: `Bearer ${token}` }) },
      body: form ? body : body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    assert.equal(res.status, status, `${method} ${path} -> ${text}`);
    return text ? JSON.parse(text) : undefined;
  };
  const { data } = await make()("POST", path, path.endsWith("register") ? 201 : 200, account);
  return Object.assign(make(data.accessToken), { token: data.accessToken as string });
}
let count = 0;
const customer = () => session("/auth/register", { name: "Test User", email: `u${++count}@example.com`, password: "secret-pass" });

const shipping = { fullName: "Test User", address: "12 Main Street", city: "Springfield", postalCode: "12345", phone: "+1 555-0100" };
const product = { name: "Test Lamp", description: "A lamp", price: 19.99, stock: 5, categoryId: 3 };
const png = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const form = (data: Buffer, name = "photo.png", field = "image") => {
  const f = new FormData();
  f.append(field, new Blob([new Uint8Array(data)]), name);
  return f;
};

const adminRoutes = [
  ["POST", "/admin/products"], ["PATCH", "/admin/products/1"], ["DELETE", "/admin/products/1"], ["POST", "/admin/products/1/image"],
  ["GET", "/admin/orders"], ["GET", "/admin/orders/1"], ["PATCH", "/admin/orders/1"],
] as const;

test("admin endpoints: 401 without login, 403 for customers", async () => {
  const user = await customer();
  for (const [method, path] of adminRoutes) {
    assert.equal((await fetch(`${api.base}/api${path}`, { method })).status, 401);
    assert.equal((await user(method, path, 403)).error.code, "FORBIDDEN");
  }
});

test("admin: create, edit and delete a product", async () => {
  const { data } = await admin("POST", "/admin/products", 201, product);
  assert.equal(data.price, 19.99);
  assert.equal(data.category.slug, "home-kitchen");
  const edited = (await admin("PATCH", `/admin/products/${data.id}`, 200, { price: 0.07, stock: 0 })).data;
  assert.deepEqual([edited.price, edited.stock, edited.name], [0.07, 0, "Test Lamp"]);
  assert.deepEqual((await admin("GET", `/products/${data.id}`, 200)).data, edited);
  await admin("DELETE", `/admin/products/${data.id}`, 204);
  await admin("GET", `/products/${data.id}`, 404);
  await admin("DELETE", `/admin/products/${data.id}`, 404);
  await admin("PATCH", `/admin/products/${data.id}`, 404, { stock: 1 });
});

test("admin: product validation", async () => {
  const cases = { name: "", description: "", price: 1.999, stock: -1, categoryId: 99 };
  for (const [field, value] of Object.entries(cases)) {
    const { error } = await admin("POST", "/admin/products", 400, { ...product, [field]: value });
    assert.deepEqual(error.details.map((d: any) => d.field), [field]);
  }
  await admin("PATCH", "/admin/products/1", 400, {});
});

test("deleting a product keeps old orders and empties it from carts", async () => {
  const user = await customer();
  const { data } = await admin("POST", "/admin/products", 201, product);
  await user("POST", "/cart/items", 200, { productId: data.id });
  const order = (await user("POST", "/orders", 201, shipping)).data;
  await user("POST", "/cart/items", 200, { productId: data.id });
  await admin("DELETE", `/admin/products/${data.id}`, 204);
  assert.equal((await user("GET", "/cart", 200)).data.itemCount, 0);
  const item = (await user("GET", `/orders/${order.id}`, 200)).data.items[0];
  assert.deepEqual([item.productId, item.name], [null, "Test Lamp"]);
  await user("POST", `/orders/${order.id}/cancel`, 200);
});

test("product image upload: full URL that can be downloaded", async () => {
  const { data } = await admin("POST", "/admin/products/2/image", 200, form(png));
  assert.ok(data.imageUrl.startsWith(`${api.base}/uploads/`), data.imageUrl);
  assert.ok(data.imageUrl.endsWith(".png"));
  const res = await fetch(data.imageUrl, { headers: { Origin: "http://localhost:5173" } });
  assert.equal(res.headers.get("content-type"), "image/png");
  assert.equal(res.headers.get("access-control-allow-origin"), "*");
  assert.deepEqual(Buffer.from(await res.arrayBuffer()), png);
  assert.equal((await admin("GET", "/products/2", 200)).data.imageUrl, data.imageUrl);
  await admin("POST", "/admin/products/9999/image", 404, form(png));
});

test("upload errors", async () => {
  const user = await customer();
  assert.equal((await user("POST", "/me/avatar", 415, form(Buffer.from("<script>"), "fake.png"))).error.code, "UNSUPPORTED_IMAGE");
  assert.equal((await user("POST", "/me/avatar", 413, form(Buffer.alloc(5 * 1024 * 1024 + 1)))).error.code, "FILE_TOO_LARGE");
  assert.equal((await user("POST", "/me/avatar", 400)).error.details[0].field, "image");
  assert.equal((await user("POST", "/me/avatar", 400, form(png, "a.png", "photo"))).error.code, "INVALID_UPLOAD");
  assert.equal((await fetch(`${api.base}/api/me/avatar`, { method: "POST", body: form(png) })).status, 401);
  assert.equal((await fetch(`${api.base}/uploads/..%2f.env`)).status, 404);
});

test("avatar: upload, replace, remove, and old files are deleted", async () => {
  const user = await customer();
  assert.equal((await user("GET", "/me", 200)).data.avatarUrl, null);
  const first = (await user("POST", "/me/avatar", 200, form(png))).data.avatarUrl;
  const second = (await user("POST", "/me/avatar", 200, form(png))).data.avatarUrl;
  assert.equal((await fetch(first)).status, 404);
  assert.equal((await fetch(second)).status, 200);
  assert.equal((await user("DELETE", "/me/avatar", 200)).data.avatarUrl, null);
  assert.equal((await fetch(second)).status, 404);
  await user("DELETE", "/me/avatar", 200);
  assert.ok(existsSync(process.env.UPLOAD_DIR!) && readdirSync(process.env.UPLOAD_DIR!).length > 0);
});

test("reviews: post once, rating is updated", async () => {
  const [a, b] = [await customer(), await customer()];
  const { data } = await a("POST", "/products/8/reviews", 201, { rating: 5, comment: " Great " });
  assert.deepEqual([data.author, data.rating, data.comment], ["Test User", 5, "Great"]);
  await b("POST", "/products/8/reviews", 201, { rating: 2, comment: "Not for me" });
  const product = (await a("GET", "/products/8", 200)).data;
  assert.deepEqual([product.rating, product.reviewCount], [3.5, 2]);
  assert.equal((await a("GET", "/products/8/reviews", 200)).data.length, 2);
  assert.equal((await a("POST", "/products/8/reviews", 409, { rating: 1, comment: "Again" })).error.code, "ALREADY_REVIEWED");
  await a("POST", "/products/8/reviews", 400, { rating: 6, comment: "" });
  await a("POST", "/products/9999/reviews", 404, { rating: 5, comment: "Hi there" });
  assert.equal((await fetch(`${api.base}/api/products/8/reviews`, { method: "POST" })).status, 401);
});

test("admin orders: list, status steps, stock returned on cancel", async () => {
  const user = await customer();
  const stock = async () => (await user("GET", "/products/4", 200)).data.stock;
  const start = await stock();
  const buy = async () => {
    await user("POST", "/cart/items", 200, { productId: 4 });
    return (await user("POST", "/orders", 201, shipping)).data.id;
  };
  const id = await buy();
  const { data } = await admin("GET", "/admin/orders?status=pending&limit=1", 200);
  assert.equal(data[0].id, id);
  assert.equal(data[0].customer.name, "Test User");
  assert.deepEqual(Object.keys(data[0].customer).sort(), ["email", "id", "name"]);
  assert.equal((await admin("PATCH", `/admin/orders/${id}`, 409, { status: "delivered" })).error.code, "INVALID_STATUS_CHANGE");
  assert.equal((await admin("PATCH", `/admin/orders/${id}`, 200, { status: "shipped" })).data.status, "shipped");
  assert.equal((await user("POST", `/orders/${id}/cancel`, 409)).error.code, "INVALID_STATUS_CHANGE");
  await admin("PATCH", `/admin/orders/${id}`, 200, { status: "delivered" });
  assert.equal((await admin("GET", `/admin/orders/${id}`, 200)).data.status, "delivered");
  assert.equal(await stock(), start - 1);
  await admin("PATCH", `/admin/orders/${await buy()}`, 200, { status: "cancelled" });
  assert.equal(await stock(), start - 1);
  await admin("PATCH", `/admin/orders/${id}`, 400, { status: "lost" });
  await admin("PATCH", "/admin/orders/9999", 404, { status: "shipped" });
  await admin("GET", "/admin/orders/9999", 404);
});

function open(token?: string) {
  const socket: Socket = connect(api.base, { auth: { token }, reconnection: false, forceNew: true });
  const events: unknown[] = [];
  socket.onAny((name, data) => events.push([name, data]));
  const ready = new Promise<string>((resolve) => {
    socket.on("connect", () => resolve("connected"));
    socket.on("connect_error", (err) => resolve(err.message));
  });
  return { socket, events, ready };
}

test("live updates reach the owner and admins only", async () => {
  const [owner, other] = [await customer(), await customer()];
  const sockets = [open(owner.token), open(admin.token), open(other.token)] as const;
  try {
    for (const s of sockets) assert.equal(await s.ready, "connected");
    await owner("POST", "/cart/items", 200, { productId: 10 });
    const { id } = (await owner("POST", "/orders", 201, shipping)).data;
    await admin("PATCH", `/admin/orders/${id}`, 200, { status: "shipped" });
    await new Promise((resolve) => setTimeout(resolve, 300));
    const expected = [["order:created", { id, status: "pending" }], ["order:updated", { id, status: "shipped" }]];
    assert.deepEqual(sockets[0].events, expected);
    assert.deepEqual(sockets[1].events, expected);
    assert.deepEqual(sockets[2].events, []);
  } finally {
    for (const s of sockets) s.socket.close();
  }
});

test("live updates need a valid token", async () => {
  for (const token of [undefined, "wrong"]) {
    const s = open(token);
    assert.equal(await s.ready, "UNAUTHORIZED");
    s.socket.close();
  }
});
