const query = (name: string, description: string, schema: object) => ({ name, in: "query", description, schema });
const ref = (name: string) => ({ $ref: `#/components/schemas/${name}` });
const json = (description: string, schema: object) => ({ description, content: { "application/json": { schema } } });
const object = (properties: Record<string, object>) => ({ type: "object", required: Object.keys(properties), properties });
const int = { type: "integer" };
const str = { type: "string" };
const money = { type: "number", example: 24.99 };
const orderStatus = { type: "string", enum: ["pending", "shipped", "delivered", "cancelled"] };
const date = { type: "string", format: "date-time" };

const practice = [
  query("delay", "Practice mode: wait this many milliseconds before answering", { type: "integer", minimum: 0, maximum: 10000 }),
  query("fail", "Practice mode: answer with this error status, e.g. 500", { type: "integer", minimum: 400, maximum: 599 }),
];
const paging = [
  query("page", "Page number, starting at 1", { type: "integer", minimum: 1, default: 1 }),
  query("limit", "Items per page", { type: "integer", minimum: 1, maximum: 50, default: 10 }),
];
const id = { name: "id", in: "path", required: true, schema: { type: "integer", minimum: 1 }, example: 1 };
const badRequest = { 400: json("A value is not valid", ref("Error")) };
const missing = { 404: json("Product not found", ref("Error")) };
const list = (item: string) => object({ data: { type: "array", items: ref(item) }, pagination: ref("Pagination") });

const unauthorized = { 401: json("Not logged in, or the token is invalid or expired", ref("Error")) };
const body = (example: Record<string, unknown>, required = Object.keys(example)) => ({
  required: true,
  content: { "application/json": { schema: {
    type: "object",
    required: required.length ? required : undefined,
    properties: Object.fromEntries(Object.entries(example).map(([key, value]) => [key, { type: "string", example: value }])),
  } } },
});
const loggedIn = [{ bearerAuth: [] }];
const session = object({ data: object({ user: ref("User"), accessToken: str, refreshToken: str }) });
const tokens = object({ data: object({ accessToken: str, refreshToken: str }) });
const user = object({ data: ref("User") });
const cart = { 200: json("The whole cart", object({ data: ref("Cart") })) };
const order = object({ data: ref("Order") });
const conflict = (description: string) => ({ 409: json(description, ref("Error")) });
const productId = { ...id, description: "Product ID" };
const orderId = { ...id, description: "Order ID" };
const jsonBody = (schema: object) => ({ required: true, content: { "application/json": { schema } } });
const forbidden = { 403: json("Only for admins", ref("Error")) };
const orderMissing = { 404: json("Order not found", ref("Error")) };
const image = { required: true, content: { "multipart/form-data": { schema: object({ image: { type: "string", format: "binary" } }) } } };
const uploadErrors = { 413: json("Larger than 5 MB", ref("Error")), 415: json("Not a JPG, PNG or WebP image", ref("Error")) };
const adminOrder = object({ data: ref("AdminOrder") });
const productFields = {
  name: { type: "string", example: "Table Lamp" }, description: { type: "string", example: "A warm light for your desk" },
  price: { type: "number", example: 19.99 }, stock: { type: "integer", example: 10 }, categoryId: { type: "integer", example: 3 },
};
const quantity = { type: "integer", minimum: 1, maximum: 99, example: 2 };

export const openapi = {
  openapi: "3.0.3",
  info: {
    title: "Shop API",
    version: "1.0.0",
    description: "A practice backend for React and Flutter. Add `delay` or `fail` to any request to practise loading and error states.\n\nTo use the locked endpoints: log in with `demo@example.com` / `password123`, copy the `accessToken`, click **Authorize** and paste it.",
  },
  paths: {
    "/api/health": {
      get: { tags: ["Health"], summary: "Check that the API is running", parameters: practice,
        responses: { 200: json("OK", object({ status: str })), ...badRequest } },
    },
    "/api/categories": {
      get: { tags: ["Products"], summary: "List all categories", parameters: practice,
        responses: { 200: json("Categories", object({ data: { type: "array", items: ref("CategoryWithCount") } })), ...badRequest } },
    },
    "/api/products": {
      get: {
        tags: ["Products"], summary: "Search, filter, sort and page through products",
        parameters: [
          query("search", "Text to find in the name or description", str),
          query("category", "Category slug, e.g. books", str),
          query("minPrice", "Lowest price", { type: "number", minimum: 0 }),
          query("maxPrice", "Highest price", { type: "number", minimum: 0 }),
          query("inStock", "true: only in stock, false: only sold out", { type: "string", enum: ["true", "false"] }),
          query("sort", "Sort order", { type: "string", enum: ["newest", "price_asc", "price_desc", "rating", "name"], default: "newest" }),
          ...paging, ...practice,
        ],
        responses: { 200: json("A page of products", list("Product")), ...badRequest },
      },
    },
    "/api/products/{id}": {
      get: { tags: ["Products"], summary: "Get one product", parameters: [id, ...practice],
        responses: { 200: json("The product", object({ data: ref("Product") })), ...badRequest, ...missing } },
    },
    "/api/products/{id}/reviews": {
      get: { tags: ["Products"], summary: "List a product's reviews, newest first", parameters: [id, ...paging, ...practice],
        responses: { 200: json("A page of reviews", list("Review")), ...badRequest, ...missing } },
      post: { tags: ["Products"], summary: "Post a review (one per product)", security: loggedIn, parameters: [id, ...practice],
        requestBody: jsonBody(object({ rating: { type: "integer", minimum: 1, maximum: 5, example: 5 }, comment: { type: "string", example: "Works very well" } })),
        responses: { 201: json("Review saved", object({ data: ref("Review") })), ...badRequest, ...unauthorized, ...missing, ...conflict("You already reviewed this product") } },
    },
    "/api/auth/register": {
      post: { tags: ["Auth"], summary: "Create an account", parameters: practice,
        requestBody: body({ name: "Maya", email: "maya@example.com", password: "secret-pass" }),
        responses: { 201: json("Account created and logged in", session), ...badRequest, 409: json("Email already used", ref("Error")) } },
    },
    "/api/auth/login": {
      post: { tags: ["Auth"], summary: "Log in", parameters: practice,
        requestBody: body({ email: "demo@example.com", password: "password123" }),
        responses: { 200: json("Logged in", session), ...badRequest, 401: json("Wrong email or password", ref("Error")) } },
    },
    "/api/auth/refresh": {
      post: { tags: ["Auth"], summary: "Swap a refresh token for a new pair of tokens (each works once)", parameters: practice,
        requestBody: body({ refreshToken: "paste-refresh-token" }),
        responses: { 200: json("New tokens", tokens), ...badRequest, 401: json("Token used, expired or unknown: log in again", ref("Error")) } },
    },
    "/api/auth/logout": {
      post: { tags: ["Auth"], summary: "Log out by cancelling the refresh token", parameters: practice,
        requestBody: body({ refreshToken: "paste-refresh-token" }),
        responses: { 204: { description: "Logged out" }, ...badRequest } },
    },
    "/api/me": {
      get: { tags: ["Profile"], summary: "Get my profile", security: loggedIn, parameters: practice,
        responses: { 200: json("My profile", user), ...badRequest, ...unauthorized } },
      patch: { tags: ["Profile"], summary: "Change my name or phone", security: loggedIn, parameters: practice,
        requestBody: body({ name: "New Name", phone: "+1 555-0100" }, []),
        responses: { 200: json("Updated profile", user), ...badRequest, ...unauthorized } },
    },
    "/api/me/password": {
      put: { tags: ["Profile"], summary: "Change my password and log out other devices", security: loggedIn, parameters: practice,
        requestBody: body({ currentPassword: "password123", newPassword: "new-password" }),
        responses: { 200: json("New tokens", tokens), 400: json("A value is not valid, or the current password is wrong", ref("Error")), ...unauthorized } },
    },
    "/api/cart": {
      get: { tags: ["Cart"], summary: "Get my cart", security: loggedIn, parameters: practice,
        responses: { ...cart, ...badRequest, ...unauthorized } },
      delete: { tags: ["Cart"], summary: "Empty my cart", security: loggedIn, parameters: practice,
        responses: { ...cart, ...badRequest, ...unauthorized } },
    },
    "/api/cart/items": {
      post: { tags: ["Cart"], summary: "Add a product (adds to the quantity already there)", security: loggedIn, parameters: practice,
        requestBody: jsonBody({ type: "object", required: ["productId"], properties: { productId: { type: "integer", example: 5 }, quantity: { ...quantity, default: 1 } } }),
        responses: { ...cart, ...badRequest, ...unauthorized, ...missing, ...conflict("Not enough stock") } },
    },
    "/api/cart/items/{id}": {
      put: { tags: ["Cart"], summary: "Set a product's quantity", security: loggedIn, parameters: [productId, ...practice],
        requestBody: jsonBody(object({ quantity })),
        responses: { ...cart, ...badRequest, ...unauthorized, ...missing, ...conflict("Not enough stock") } },
      delete: { tags: ["Cart"], summary: "Remove a product", security: loggedIn, parameters: [productId, ...practice],
        responses: { ...cart, ...badRequest, ...unauthorized } },
    },
    "/api/favourites": {
      get: { tags: ["Favourites"], summary: "List my favourites, newest first", security: loggedIn, parameters: practice,
        responses: { 200: json("Favourite products", object({ data: { type: "array", items: ref("Product") } })), ...badRequest, ...unauthorized } },
    },
    "/api/favourites/{id}": {
      put: { tags: ["Favourites"], summary: "Add a favourite", security: loggedIn, parameters: [productId, ...practice],
        responses: { 204: { description: "Saved" }, ...badRequest, ...unauthorized, ...missing } },
      delete: { tags: ["Favourites"], summary: "Remove a favourite", security: loggedIn, parameters: [productId, ...practice],
        responses: { 204: { description: "Removed" }, ...badRequest, ...unauthorized } },
    },
    "/api/orders": {
      get: { tags: ["Orders"], summary: "List my orders, newest first", security: loggedIn,
        parameters: [query("status", "Only orders with this status", orderStatus), ...paging, ...practice],
        responses: { 200: json("A page of orders", list("Order")), ...badRequest, ...unauthorized } },
      post: { tags: ["Orders"], summary: "Check out: turn my cart into an order (no real payment)", security: loggedIn, parameters: practice,
        requestBody: jsonBody(ref("Shipping")),
        responses: { 201: json("Order placed", order), 400: json("A value is not valid, or the cart is empty", ref("Error")), ...unauthorized, ...conflict("Not enough stock") } },
    },
    "/api/orders/{id}": {
      get: { tags: ["Orders"], summary: "Get one of my orders", security: loggedIn, parameters: [orderId, ...practice],
        responses: { 200: json("The order", order), ...badRequest, ...unauthorized, 404: json("Order not found", ref("Error")) } },
    },
    "/api/orders/{id}/cancel": {
      post: { tags: ["Orders"], summary: "Cancel a pending order", security: loggedIn, parameters: [orderId, ...practice],
        responses: { 200: json("The cancelled order", order), ...badRequest, ...unauthorized, 404: json("Order not found", ref("Error")), ...conflict("The order is no longer pending") } },
    },
    "/api/me/avatar": {
      post: { tags: ["Profile"], summary: "Upload my photo (JPG, PNG or WebP, up to 5 MB)", security: loggedIn, parameters: practice, requestBody: image,
        responses: { 200: json("Updated profile", user), ...badRequest, ...unauthorized, ...uploadErrors } },
      delete: { tags: ["Profile"], summary: "Remove my photo", security: loggedIn, parameters: practice,
        responses: { 200: json("Updated profile", user), ...badRequest, ...unauthorized } },
    },
    "/api/admin/products": {
      post: { tags: ["Admin"], summary: "Create a product", security: loggedIn, parameters: practice, requestBody: jsonBody(object(productFields)),
        responses: { 201: json("The new product", object({ data: ref("Product") })), ...badRequest, ...unauthorized, ...forbidden } },
    },
    "/api/admin/products/{id}": {
      patch: { tags: ["Admin"], summary: "Change a product (send only the fields to change)", security: loggedIn, parameters: [productId, ...practice],
        requestBody: jsonBody({ type: "object", properties: productFields }),
        responses: { 200: json("The product", object({ data: ref("Product") })), ...badRequest, ...unauthorized, ...forbidden, ...missing } },
      delete: { tags: ["Admin"], summary: "Delete a product", security: loggedIn, parameters: [productId, ...practice],
        responses: { 204: { description: "Deleted" }, ...badRequest, ...unauthorized, ...forbidden, ...missing } },
    },
    "/api/admin/products/{id}/image": {
      post: { tags: ["Admin"], summary: "Upload a product image (JPG, PNG or WebP, up to 5 MB)", security: loggedIn, parameters: [productId, ...practice], requestBody: image,
        responses: { 200: json("The product", object({ data: ref("Product") })), ...badRequest, ...unauthorized, ...forbidden, ...missing, ...uploadErrors } },
    },
    "/api/admin/orders": {
      get: { tags: ["Admin"], summary: "List everyone's orders, newest first", security: loggedIn,
        parameters: [query("status", "Only orders with this status", orderStatus), ...paging, ...practice],
        responses: { 200: json("A page of orders", list("AdminOrder")), ...badRequest, ...unauthorized, ...forbidden } },
    },
    "/api/admin/orders/{id}": {
      get: { tags: ["Admin"], summary: "Get any order", security: loggedIn, parameters: [orderId, ...practice],
        responses: { 200: json("The order", adminOrder), ...badRequest, ...unauthorized, ...forbidden, ...orderMissing } },
      patch: { tags: ["Admin"], summary: "Change the status: pending to shipped or cancelled, shipped to delivered", security: loggedIn, parameters: [orderId, ...practice],
        requestBody: jsonBody(object({ status: { type: "string", enum: ["shipped", "delivered", "cancelled"] } })),
        responses: { 200: json("The order", adminOrder), ...badRequest, ...unauthorized, ...forbidden, ...orderMissing, ...conflict("This status cannot follow the current one") } },
    },
  },
  components: {
    securitySchemes: { bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" } },
    schemas: {
      Category: object({ id: int, name: str, slug: str }),
      CategoryWithCount: object({ id: int, name: str, slug: str, productCount: int }),
      Product: object({
        id: int, name: str, description: str, price: { type: "number", example: 79.99 }, imageUrl: str,
        stock: int, rating: { type: "number", example: 4.2 }, reviewCount: int, createdAt: date, category: ref("Category"),
      }),
      Cart: object({
        items: { type: "array", items: object({ product: ref("Product"), quantity: int, lineTotal: money }) },
        itemCount: int, subtotal: money, shippingFee: money, total: money,
      }),
      Shipping: object({
        fullName: { type: "string", example: "Maya Lee" }, address: { type: "string", example: "12 Main Street" },
        city: { type: "string", example: "Springfield" }, postalCode: { type: "string", example: "12345" },
        phone: { type: "string", example: "+1 555-0100" },
      }),
      Order: object({
        id: int, status: orderStatus, createdAt: date,
        items: { type: "array", items: object({
          productId: { type: "integer", nullable: true }, name: str, imageUrl: str, price: money, quantity: int, lineTotal: money,
        }) },
        subtotal: money, shippingFee: money, total: money, shipping: ref("Shipping"),
      }),
      AdminOrder: { allOf: [ref("Order"), object({ customer: object({ id: int, name: str, email: str }) })] },
      User: object({ id: int, name: str, email: str, phone: { type: "string", nullable: true }, avatarUrl: { type: "string", nullable: true }, role: { type: "string", enum: ["customer", "admin"] }, createdAt: date }),
      Review: object({ id: int, author: str, rating: { type: "integer", minimum: 1, maximum: 5 }, comment: str, createdAt: date, productId: int, userId: { type: "integer", nullable: true } }),
      Pagination: object({ page: int, limit: int, total: int, totalPages: int, hasNext: { type: "boolean" } }),
      Error: object({
        error: {
          type: "object", required: ["code", "message"],
          properties: { code: str, message: str, details: { type: "array", items: object({ field: str, message: str }) } },
        },
      }),
    },
  },
};
