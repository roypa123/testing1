import "dotenv/config";
import { createHash, randomBytes } from "node:crypto";
import type { RequestHandler } from "express";
import { errors, jwtVerify, SignJWT } from "jose";
import { prisma } from "./db.js";
import { HttpError } from "./errors.js";
import type { User } from "./generated/prisma/client.js";

if (!process.env.JWT_SECRET) throw new Error("JWT_SECRET is missing. Copy it from .env.example into .env");

const secret = new TextEncoder().encode(process.env.JWT_SECRET);
const accessTtl = process.env.ACCESS_TOKEN_TTL ?? "15m";
const REFRESH_DAYS = 30;

const sha256 = (value: string) => createHash("sha256").update(value).digest("hex");

// Access token: short-lived, sent with each request. Refresh token: long-lived, used once to get a new pair.
export async function issueTokens(userId: number) {
  const accessToken = await new SignJWT()
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(userId))
    .setIssuedAt()
    .setExpirationTime(accessTtl)
    .sign(secret);
  const refreshToken = randomBytes(32).toString("base64url");
  await prisma.refreshToken.create({
    data: { userId, tokenHash: sha256(refreshToken), expiresAt: new Date(Date.now() + REFRESH_DAYS * 86_400_000) },
  });
  return { accessToken, refreshToken };
}

export async function rotateRefreshToken(token: string) {
  const invalid = new HttpError(401, "INVALID_REFRESH_TOKEN", "Please log in again");
  const tokenHash = sha256(token);
  const row = await prisma.refreshToken.findUnique({ where: { tokenHash } });
  if (!row) throw invalid;
  // Only the request that actually deletes the token may use it.
  const { count } = await prisma.refreshToken.deleteMany({ where: { tokenHash } });
  if (count === 0 || row.expiresAt < new Date()) throw invalid;
  return issueTokens(row.userId);
}

export const revokeRefreshToken = (token: string) =>
  prisma.refreshToken.deleteMany({ where: { tokenHash: sha256(token) } });

declare global {
  namespace Express {
    interface Locals {
      user: User;
    }
  }
}

// Put this before any route that needs a logged-in user. It fills res.locals.user.
export const requireAuth: RequestHandler = async (req, res, next) => {
  res.locals.user = await userFromToken(/^Bearer (\S+)$/i.exec(req.headers.authorization ?? "")?.[1] ?? "");
  next();
};

// Use after requireAuth.
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.user.role !== "admin") throw new HttpError(403, "FORBIDDEN", "Only admins can do this");
  next();
};

export async function userFromToken(token: string) {
  if (!token) throw new HttpError(401, "UNAUTHORIZED", "Please log in");
  let userId: number;
  try {
    const { payload } = await jwtVerify(token, secret, { algorithms: ["HS256"] });
    userId = Number(payload.sub);
  } catch (err) {
    if (err instanceof errors.JWTExpired) throw new HttpError(401, "TOKEN_EXPIRED", "The access token has expired");
    throw new HttpError(401, "UNAUTHORIZED", "The access token is not valid");
  }
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new HttpError(401, "UNAUTHORIZED", "This account no longer exists");
  return user;
}
