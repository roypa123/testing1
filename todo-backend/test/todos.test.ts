import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, test } from "node:test";

process.env.DB_FILE = ":memory:"; // the tests never touch todos.db
const { app } = await import("../src/app.js");
const server = app.listen(0);
await new Promise((resolve) => server.once("listening", resolve));
const base = `http://localhost:${(server.address() as AddressInfo).port}`;
after(() => { server.closeAllConnections(); server.close(); });

async function call(method: string, path: string, status: number, body?: unknown): Promise<any> {
  const res = await fetch(base + path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await res.text();
  assert.equal(res.status, status, `${method} ${path} -> ${text}`);
  return text ? JSON.parse(text) : undefined;
}

test("list: sample data, newest first", async () => {
  const { data } = await call("GET", "/api/todos", 200);
  assert.deepEqual(data.map((t: any) => t.id), [8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(data[7].completed, false);
});

test("list: search and completed filter", async () => {
  const titles = async (q: string) => (await call("GET", `/api/todos?${q}`, 200)).data.map((t: any) => t.title);
  assert.deepEqual(await titles("search=FLUTTER"), ["Build a Flutter list screen"]);
  assert.deepEqual(await titles("search=milk"), ["Buy groceries"]);
  assert.deepEqual(await titles("search=%25"), []);
  assert.equal((await titles("completed=true")).length, 3);
  assert.equal((await titles("completed=false")).length, 5);
  assert.deepEqual(await titles("completed=true&search=run"), ["Go for a run"]);
  assert.equal((await titles("search=&completed=")).length, 8);
  await call("GET", "/api/todos?completed=maybe", 400);
});

test("create, read, update, delete", async () => {
  const { data: todo } = await call("POST", "/api/todos", 201, { title: "  New todo " });
  assert.deepEqual([todo.title, todo.description, todo.completed], ["New todo", "", false]);
  assert.deepEqual((await call("GET", `/api/todos/${todo.id}`, 200)).data, todo);
  const { data: done } = await call("PATCH", `/api/todos/${todo.id}`, 200, { completed: true });
  assert.deepEqual(done, { ...todo, completed: true });
  await call("PATCH", `/api/todos/${todo.id}`, 200, { title: "Changed", description: "More" });
  assert.deepEqual((await call("GET", `/api/todos/${todo.id}`, 200)).data, { ...done, title: "Changed", description: "More" });
  await call("DELETE", `/api/todos/${todo.id}`, 204);
  for (const method of ["GET", "DELETE"]) await call(method, `/api/todos/${todo.id}`, 404);
  await call("PATCH", `/api/todos/${todo.id}`, 404, { completed: true });
});

test("invalid values", async () => {
  assert.equal((await call("POST", "/api/todos", 400, { title: "  " })).error.details[0].field, "title");
  await call("POST", "/api/todos", 400);
  await call("POST", "/api/todos", 400, "{broken");
  await call("POST", "/api/todos", 400, { title: "a".repeat(101) });
  await call("PATCH", "/api/todos/1", 400, { completed: "yes" });
  await call("PATCH", "/api/todos/1", 400, {});
  await call("GET", "/api/todos/abc", 400);
  await call("GET", "/api/nope", 404);
});

test("practice mode, CORS and docs", async () => {
  const start = performance.now();
  await call("GET", "/api/todos?delay=300", 200);
  assert.ok(performance.now() - start >= 290);
  await call("DELETE", "/api/todos/1?fail=500", 500);
  await call("GET", "/api/todos/1", 200);
  const res = await fetch(`${base}/api/todos/1`, { method: "OPTIONS", headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": "PATCH" } });
  assert.match(res.headers.get("access-control-allow-methods")!, /PATCH/);
  assert.match(await (await fetch(`${base}/docs/`)).text(), /swagger-ui/);
});
