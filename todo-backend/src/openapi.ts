const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (description: string, schema: object) => ({ description, content: { "application/json": { schema } } });
const data = (schema: object) => ({ type: "object", required: ["data"], properties: { data: schema } });
const query = (name: string, description: string, schema: object) => ({ name, in: "query", description, schema });

const practice = [
  query("delay", "Practice mode: wait this many milliseconds", { type: "integer", minimum: 0, maximum: 10000 }),
  query("fail", "Practice mode: answer with this error status, e.g. 500", { type: "integer", minimum: 400, maximum: 599 }),
];
const id = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 }, example: 1 };
const badRequest = { 400: json("A value is not valid", ref("Error")) };
const missing = { 404: json("Todo not found", ref("Error")) };
const fields = {
  title: { type: "string", maxLength: 100, example: "Buy milk" },
  description: { type: "string", maxLength: 500, example: "Two bottles" },
  completed: { type: "boolean", example: false },
};
const body = (required?: string[]) => ({
  required: true,
  content: { "application/json": { schema: { type: "object", required, properties: fields } } },
});

export const openapi = {
  openapi: "3.0.3",
  info: { title: "Todo API", version: "1.0.0", description: "A simple CRUD backend for practising React and Flutter." },
  tags: [{ name: "Todos" }],
  paths: {
    "/api/todos": {
      get: {
        tags: ["Todos"], summary: "List todos, newest first",
        parameters: [
          query("search", "Text to find in the title or description", { type: "string" }),
          query("completed", "true: only done, false: only open", { type: "string", enum: ["true", "false"] }),
          ...practice,
        ],
        responses: { 200: json("The todos", data({ type: "array", items: ref("Todo") })), ...badRequest },
      },
      post: { tags: ["Todos"], summary: "Create a todo", parameters: practice, requestBody: body(["title"]),
        responses: { 201: json("The new todo", data(ref("Todo"))), ...badRequest } },
    },
    "/api/todos/{id}": {
      get: { tags: ["Todos"], summary: "Get one todo", parameters: [id, ...practice],
        responses: { 200: json("The todo", data(ref("Todo"))), ...badRequest, ...missing } },
      patch: { tags: ["Todos"], summary: "Update a todo (send only the fields to change)", parameters: [id, ...practice], requestBody: body(),
        responses: { 200: json("The updated todo", data(ref("Todo"))), ...badRequest, ...missing } },
      delete: { tags: ["Todos"], summary: "Delete a todo", parameters: [id, ...practice],
        responses: { 204: { description: "Deleted" }, ...badRequest, ...missing } },
    },
  },
  components: {
    schemas: {
      Todo: {
        type: "object", required: ["id", "title", "description", "completed", "createdAt"],
        properties: { id: { type: "integer", example: 1 }, ...fields, createdAt: { type: "string", format: "date-time" } },
      },
      Error: {
        type: "object", required: ["error"],
        properties: { error: {
          type: "object", required: ["message"],
          properties: {
            message: { type: "string" },
            details: { type: "array", items: { type: "object", properties: { field: { type: "string" }, message: { type: "string" } } } },
          },
        } },
      },
    },
  },
};
