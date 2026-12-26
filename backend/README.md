# Shop API

A practice backend for learning React and Flutter. Built with Express, TypeScript, Prisma and SQLite.

## Start

First time only (on Mac or Linux use `cp` instead of `copy`):

```
npm install
copy .env.example .env
npm run setup
```

Then:

```
npm run dev
```

- API: http://localhost:4000/api
- Docs, where you can try every endpoint: http://localhost:4000/docs

## Endpoints

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Is the API running? |
| `GET /api/categories` | All categories |
| `GET /api/products` | Products: `search`, `category`, `minPrice`, `maxPrice`, `inStock`, `sort`, `page`, `limit` |
| `GET /api/products/:id` | One product |
| `GET /api/products/:id/reviews` | Its reviews: `page`, `limit` |
| `POST /api/auth/register` | Create an account: `name`, `email`, `password` (8+ characters) |
| `POST /api/auth/login` | Log in: `email`, `password` |
| `POST /api/auth/refresh` | New tokens: `refreshToken` |
| `POST /api/auth/logout` | Log out: `refreshToken` |
| `GET /api/me` | My profile (login needed) |
| `PATCH /api/me` | Change `name` or `phone` (login needed) |
| `PUT /api/me/password` | `currentPassword`, `newPassword` (login needed) |
| `GET /api/cart` | My cart with totals |
| `POST /api/cart/items` | Add a product: `productId`, `quantity` |
| `PUT /api/cart/items/:productId` | Set its `quantity` |
| `DELETE /api/cart/items/:productId` | Remove it |
| `DELETE /api/cart` | Empty the cart |
| `GET /api/favourites` | My favourite products |
| `PUT` or `DELETE /api/favourites/:productId` | Add or remove a favourite |
| `POST /api/orders` | Check out: `fullName`, `address`, `city`, `postalCode`, `phone` |
| `GET /api/orders` | My orders: `status`, `page`, `limit` |
| `GET /api/orders/:id` | One order |
| `POST /api/orders/:id/cancel` | Cancel a pending order |
| `POST /api/products/:id/reviews` | Post a review: `rating` 1 to 5, `comment` (login needed) |
| `POST` or `DELETE /api/me/avatar` | Upload or remove my photo |
| `POST /api/admin/products` | Create: `name`, `description`, `price`, `stock`, `categoryId` |
| `PATCH` or `DELETE /api/admin/products/:id` | Change or delete a product |
| `POST /api/admin/products/:id/image` | Upload its image |
| `GET /api/admin/orders` | Everyone's orders: `status`, `page`, `limit` |
| `GET` or `PATCH /api/admin/orders/:id` | Read an order, or change its `status` |

Admin endpoints need the admin account; customers get a 403.

Cart, favourites and orders need login. Every cart change returns the whole cart. Shipping costs 4.99 and is free from 50.00.
Checkout takes no payment.

`sort` is one of `newest`, `price_asc`, `price_desc`, `rating`, `name`.

Results are in `data`; lists with pages also have `pagination`. Errors always look like this:

```json
{ "error": { "code": "NOT_FOUND", "message": "Product 9999 was not found" } }
```

Validation errors (400) also have `details`, a list of `{ field, message }`.

## Login

Sample accounts, both with password `password123`: `demo@example.com` (customer) and `admin@example.com` (admin).

1. Log in or register. You get an `accessToken` (15 minutes) and a `refreshToken` (30 days).
2. Send `Authorization: Bearer <accessToken>` with requests that need login.
3. On a 401 with code `TOKEN_EXPIRED`, call `/auth/refresh`, save **both** new tokens and repeat the request.
4. If the refresh also returns 401, show the login screen.

Each refresh token works once. If several requests fail together, refresh once and let the others wait for it.
To practise this, set `ACCESS_TOKEN_TTL="30s"` in `.env` and restart.

Store tokens with `flutter_secure_storage` in Flutter. In React, `localStorage` is fine for practice; real apps
usually keep the refresh token in an httpOnly cookie, which page scripts cannot read.

## Practice mode

Works on every `/api` endpoint:

- `?delay=2000` waits 2 seconds: practise loading states
- `?fail=500` returns that error: practise error messages and retry

Product 8 has no reviews, and `?search=zzzz` finds nothing: practise empty states.

## Base URL for your frontend

| Where the app runs | Base URL |
|---|---|
| React, Flutter web, Flutter Windows, iOS simulator | `http://localhost:4000/api` |
| Android emulator | `http://10.0.2.2:4000/api` |
| Real phone on the same Wi-Fi | `http://<your computer's IP>:4000/api` |

Android and iOS block plain `http` in some builds. If requests fail on a phone, allow cleartext traffic for development.
Product photos come from picsum.photos, so they need internet access.

## Image upload

Send a multipart form with the file in the field `image`. JPG, PNG or WebP, up to 5 MB.

```js
// React: do not set Content-Type yourself, the browser does it
const form = new FormData();
form.append("image", file);
await fetch(`${API}/me/avatar`, { method: "POST", headers: { Authorization: `Bearer ${token}` }, body: form });
```

```dart
// Flutter, with the http package
final req = http.MultipartRequest('POST', Uri.parse('$api/me/avatar'))
  ..headers['Authorization'] = 'Bearer $token'
  ..files.add(await http.MultipartFile.fromPath('image', path));
await req.send();
```

## Live updates

Socket.IO runs on the same port. Connect to the address **without** `/api`.

| Event | Sent when | Data |
|---|---|---|
| `order:created` | An order is placed | `{ id, status }` |
| `order:updated` | Its status changes | `{ id, status }` |

Customers get events for their own orders, admins for all orders.

```js
// React: npm install socket.io-client
const socket = io("http://localhost:4000", { auth: { token } });
socket.on("order:updated", ({ id, status }) => { /* update the screen */ });
socket.on("connect_error", (err) => { /* "TOKEN_EXPIRED": refresh the token, then connect again */ });
```

```dart
// Flutter, with the socket_io_client package
final socket = io('http://10.0.2.2:4000',
    OptionBuilder().setTransports(['websocket']).setAuth({'token': token}).build());
socket.on('order:updated', (data) { /* update the screen */ });
```

To see it work: log in as the demo user in your app, then change that order's status as admin in the docs page.

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Start, and restart when a file changes |
| `npm start` | Start without watching |
| `npm test` | Test every endpoint, using a separate database |
| `npm run typecheck` | Check the TypeScript types |
| `npm run seed` | Reset all data, **including accounts you registered** |
| `npm run studio` | Browse the database |
