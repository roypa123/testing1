# Todo API

A simple CRUD backend for practising React and Flutter. Needs Node 24 or newer.

```
npm install
npm run dev
```

- API: http://localhost:4001/api/todos
- Docs, where you can try every endpoint: http://localhost:4001/docs
- From the Android emulator: http://10.0.2.2:4001/api/todos

| Endpoint | What it does |
|---|---|
| `GET /api/todos` | List todos. Optional: `?search=milk`, `?completed=true` |
| `GET /api/todos/:id` | Get one |
| `POST /api/todos` | Create: `title`, and optionally `description`, `completed` |
| `PATCH /api/todos/:id` | Change any of those fields |
| `DELETE /api/todos/:id` | Delete |

A todo looks like this:

```json
{ "id": 1, "title": "Buy groceries", "description": "Milk and eggs", "completed": false, "createdAt": "2026-01-01T10:00:00.000Z" }
```

Results are in `data`. Errors look like `{ "error": { "message": "..." } }`; validation errors also have `details`,
a list of `{ field, message }`.

Add `?delay=2000` to make a request slow, or `?fail=500` to make it fail, and practise loading and error states.

The database is created with sample todos on the first start. To reset it, stop the server and delete `todos.db`.
Run the tests with `npm test`.
