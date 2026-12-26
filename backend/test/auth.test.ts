import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { SignJWT } from "jose";
import { startApi } from "./setup.js";

let api: Awaited<ReturnType<typeof startApi>>;
before(async () => { api = await startApi("test-auth.db"); });
after(() => api?.stop());

async function call(method: string, path: string, status: number, body?: unknown, token?: string): Promise<any> {
  const res = await fetch(`${api.base}/api${path}`, {
    method,
    headers: { "Content-Type": "application/json", ...(token && { Authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
  const text = await res.text();
  assert.equal(res.status, status, `${method} ${path} -> ${text}`);
  return text ? JSON.parse(text) : undefined;
}

const demo = { email: "demo@example.com", password: "password123" };
const login = async (who = demo) => (await call("POST", "/auth/login", 200, who)).data;
let count = 0;
const register = async () => {
  const account = { name: "Test User", email: `user${++count}@example.com`, password: "secret-pass" };
  return { account, ...(await call("POST", "/auth/register", 201, account)).data };
};

test("register returns the user and working tokens, never the password", async () => {
  const { data } = await call("POST", "/auth/register", 201, {
    name: " Maya ", email: "Maya@Example.com", password: "secret-pass", role: "admin",
  });
  assert.equal(data.user.name, "Maya");
  assert.equal(data.user.email, "maya@example.com");
  assert.equal(data.user.role, "customer", "a client must not choose its own role");
  assert.doesNotMatch(JSON.stringify(data), /passwordHash|secret-pass/);
  assert.equal((await call("GET", "/me", 200, undefined, data.accessToken)).data.id, data.user.id);
  const row = await api.prisma.user.findUniqueOrThrow({ where: { id: data.user.id } });
  assert.doesNotMatch(row.passwordHash, /secret-pass/);
});

test("register: taken email is 409, in any letter case", async () => {
  const body = { name: "Someone", email: "DEMO@example.com", password: "secret-pass" };
  assert.equal((await call("POST", "/auth/register", 409, body)).error.code, "EMAIL_TAKEN");
});

test("register: lists every invalid field", async () => {
  const { error } = await call("POST", "/auth/register", 400, { name: "A", email: "nope", password: "short" });
  assert.deepEqual(error.details.map((d: any) => d.field).sort(), ["email", "name", "password"]);
  await call("POST", "/auth/register", 400);
  assert.equal((await call("POST", "/auth/register", 400, "{broken")).error.code, "INVALID_JSON");
});

test("login: demo and admin accounts", async () => {
  assert.equal((await login()).user.role, "customer");
  assert.equal((await login({ ...demo, email: "admin@example.com" })).user.role, "admin");
});

test("login: wrong password and unknown email give the same error", async () => {
  const a = await call("POST", "/auth/login", 401, { ...demo, password: "wrong" });
  const b = await call("POST", "/auth/login", 401, { ...demo, email: "nobody@example.com" });
  assert.equal(a.error.code, "INVALID_CREDENTIALS");
  assert.deepEqual(a, b);
  await call("POST", "/auth/login", 400, {});
});

test("protected routes reject missing, invalid and expired tokens", async () => {
  for (const [method, path] of [["GET", "/me"], ["PATCH", "/me"], ["PUT", "/me/password"]] as const) {
    assert.equal((await call(method, path, 401)).error.code, "UNAUTHORIZED");
  }
  const { accessToken, refreshToken } = await login();
  await call("GET", "/me", 401, undefined, accessToken.slice(0, -4) + "AAAA");
  await call("GET", "/me", 401, undefined, refreshToken);
  const sign = (key: string, exp: number) =>
    new SignJWT().setProtectedHeader({ alg: "HS256" }).setSubject("1").setExpirationTime(exp).sign(new TextEncoder().encode(key));
  const now = Math.floor(Date.now() / 1000);
  const expired = await sign(process.env.JWT_SECRET!, now - 10);
  assert.equal((await call("GET", "/me", 401, undefined, expired)).error.code, "TOKEN_EXPIRED");
  const forged = await sign("another-secret-another-secret-12", now + 60);
  assert.equal((await call("GET", "/me", 401, undefined, forged)).error.code, "UNAUTHORIZED");
});

test("refresh gives a new pair and each refresh token works once", async () => {
  const { refreshToken } = await login();
  const { data } = await call("POST", "/auth/refresh", 200, { refreshToken });
  assert.notEqual(data.refreshToken, refreshToken);
  await call("GET", "/me", 200, undefined, data.accessToken);
  assert.equal((await call("POST", "/auth/refresh", 401, { refreshToken })).error.code, "INVALID_REFRESH_TOKEN");
  await call("POST", "/auth/refresh", 200, { refreshToken: data.refreshToken });
  await call("POST", "/auth/refresh", 400, {});
});

test("refresh: an expired refresh token is rejected", async () => {
  const { user, refreshToken } = await register();
  await api.prisma.refreshToken.updateMany({ where: { userId: user.id }, data: { expiresAt: new Date(0) } });
  await call("POST", "/auth/refresh", 401, { refreshToken });
});

test("logout ends the session and can be repeated", async () => {
  const { refreshToken } = await login();
  await call("POST", "/auth/logout", 204, { refreshToken });
  await call("POST", "/auth/refresh", 401, { refreshToken });
  await call("POST", "/auth/logout", 204, { refreshToken });
});

test("profile update", async () => {
  const { user, accessToken } = await register();
  const { data } = await call("PATCH", "/me", 200, { name: "New Name", phone: "+1 555-0100", role: "admin", email: "x@x.com" }, accessToken);
  assert.deepEqual(data, { ...user, name: "New Name", phone: "+1 555-0100" });
  assert.equal((await call("PATCH", "/me", 200, { phone: null }, accessToken)).data.phone, null);
  assert.equal((await call("GET", "/me", 200, undefined, accessToken)).data.name, "New Name");
  assert.equal((await call("PATCH", "/me", 400, { phone: "abc" }, accessToken)).error.details[0].field, "phone");
  await call("PATCH", "/me", 400, {}, accessToken);
});

test("password change logs out other sessions", async () => {
  const { account, accessToken, refreshToken } = await register();
  const change = { currentPassword: account.password, newPassword: "brand-new-pass" };
  assert.equal((await call("PUT", "/me/password", 400, { ...change, currentPassword: "wrong" }, accessToken)).error.code, "WRONG_PASSWORD");
  await call("PUT", "/me/password", 400, { ...change, newPassword: "short" }, accessToken);
  const { data } = await call("PUT", "/me/password", 200, change, accessToken);
  await call("POST", "/auth/refresh", 401, { refreshToken });
  await call("POST", "/auth/refresh", 200, { refreshToken: data.refreshToken });
  await call("POST", "/auth/login", 401, { email: account.email, password: account.password });
  await login({ email: account.email, password: change.newPassword });
});

test("practice mode works on login", async () => {
  await call("POST", "/auth/login?fail=503", 503, demo);
});
