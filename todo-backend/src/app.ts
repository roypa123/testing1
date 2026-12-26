import { setTimeout as sleep } from "node:timers/promises";
import cors from "cors";
import express, { type ErrorRequestHandler } from "express";
import swaggerUi from "swagger-ui-express";
import { z, ZodError } from "zod";
import { db } from "./db.js";
import { openapi } from "./openapi.js";

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

const idParam = z.object({ id: z.coerce.number().int().min(1).max(Number.MAX_SAFE_INTEGER) });
const title = z.string().trim().min(1, "Title is required").max(100);
const description = z.string().trim().max(500);
const createBody = z.object({ title, description: description.default(""), completed: z.boolean().default(false) });
const updateBody = z
  .object({ title, description, completed: z.boolean() })
  .partial()
  .refine((b) => Object.keys(b).length > 0, "Send title, description or completed");
const listQuery = z.object({
  search: z.string().trim().optional(),
  completed: z.enum(["true", "false", ""]).optional(),
});
const practiceQuery = z.object({
  delay: z.coerce.number().int().min(0).max(10_000).optional(),
  fail: z.coerce.number().int().min(400).max(599).optional(),
});

// SQLite has no true/false, so completed is stored as 1 or 0.
const toTodo = (row: Record<string, unknown>) => ({ ...row, completed: row.completed === 1 });

function findTodo(id: number) {
  const row = db.prepare("SELECT * FROM todos WHERE id = ?").get(id);
  if (!row) throw new HttpError(404, `Todo ${id} was not found`);
  return toTodo(row) as { id: number; title: string; description: string; completed: boolean; createdAt: string };
}

export const app = express();
app.use(cors());
app.use(express.json());

app.get("/", (_req, res) => res.redirect("/docs"));
app.get("/openapi.json", (_req, res) => {
  res.json(openapi);
});
app.use("/docs", swaggerUi.serve, swaggerUi.setup(openapi));

// Practice mode: ?delay=2000 makes a request slow, ?fail=500 makes it fail.
app.use("/api", async (req, _res, next) => {
  const { delay, fail } = practiceQuery.parse(req.query);
  if (delay) await sleep(delay);
  if (fail) throw new HttpError(fail, `Practice error with status ${fail}`);
  next();
});

// READ all, newest first
app.get("/api/todos", (req, res) => {
  const { search, completed } = listQuery.parse(req.query);
  const where: string[] = [];
  const values: (string | number)[] = [];
  if (search) {
    where.push("(instr(lower(title), lower(?)) > 0 OR instr(lower(description), lower(?)) > 0)");
    values.push(search, search);
  }
  if (completed) {
    where.push("completed = ?");
    values.push(completed === "true" ? 1 : 0);
  }
  const filter = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const rows = db.prepare(`SELECT * FROM todos ${filter} ORDER BY id DESC`).all(...values);
  res.json({ data: rows.map(toTodo) });
});

// READ one
app.get("/api/todos/:id", (req, res) => {
  res.json({ data: findTodo(idParam.parse(req.params).id) });
});

// CREATE
app.post("/api/todos", (req, res) => {
  const body = createBody.parse(req.body ?? {});
  const { lastInsertRowid } = db
    .prepare("INSERT INTO todos (title, description, completed, createdAt) VALUES (?, ?, ?, ?)")
    .run(body.title, body.description, body.completed ? 1 : 0, new Date().toISOString());
  res.status(201).json({ data: findTodo(Number(lastInsertRowid)) });
});

// UPDATE: send only the fields you want to change
app.patch("/api/todos/:id", (req, res) => {
  const { id } = idParam.parse(req.params);
  const changes = updateBody.parse(req.body ?? {});
  const todo = { ...findTodo(id), ...changes };
  db.prepare("UPDATE todos SET title = ?, description = ?, completed = ? WHERE id = ?")
    .run(todo.title, todo.description, todo.completed ? 1 : 0, id);
  res.json({ data: todo });
});

// DELETE
app.delete("/api/todos/:id", (req, res) => {
  const { id } = findTodo(idParam.parse(req.params).id);
  db.prepare("DELETE FROM todos WHERE id = ?").run(id);
  res.status(204).end();
});

app.use((req) => {
  throw new HttpError(404, `No route for ${req.method} ${req.path}`);
});

// Every error looks like { "error": { "message", "details"? } }
const errorHandler: ErrorRequestHandler = (err, _req, res, next) => {
  if (res.headersSent) return next(err);
  if (err instanceof ZodError) {
    const details = err.issues.map((i) => ({ field: i.path.join("."), message: i.message }));
    res.status(400).json({ error: { message: "Some values are not valid", details } });
  } else if (err instanceof HttpError) {
    res.status(err.status).json({ error: { message: err.message } });
  } else if (err?.status >= 400 && err.status < 500) {
    res.status(err.status).json({ error: { message: "The request is not valid" } });
  } else {
    console.error(err);
    res.status(500).json({ error: { message: "Something went wrong" } });
  }
};
app.use(errorHandler);
