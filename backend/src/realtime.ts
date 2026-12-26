import { Server } from "socket.io";
import { HttpError } from "./errors.js";
import { userFromToken } from "./tokens.js";

// Live updates. The client connects with its access token: io(url, { auth: { token } })
export const io = new Server({ cors: { origin: "*" } });

io.use(async (socket, next) => {
  try {
    const user = await userFromToken(String(socket.handshake.auth.token ?? ""));
    await socket.join(`user:${user.id}`);
    if (user.role === "admin") await socket.join("admins");
    next();
  } catch (err) {
    // The client receives this in its "connect_error" event.
    next(new Error(err instanceof HttpError ? err.code : "INTERNAL_ERROR"));
  }
});

type OrderEvent = { id: number; status: string };

// Sent to the customer who owns the order and to every admin.
export const sendOrderEvent = (event: "order:created" | "order:updated", userId: number, { id, status }: OrderEvent) =>
  io.to([`user:${userId}`, "admins"]).emit(event, { id, status });
