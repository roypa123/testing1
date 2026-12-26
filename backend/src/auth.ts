import { Router } from "express";
import { z } from "zod";
import { prisma } from "./db.js";
import { HttpError } from "./errors.js";
import { Prisma, type User } from "./generated/prisma/client.js";
import { hashPassword, verifyPassword } from "./passwords.js";
import { deleteImage, readImage, saveImage } from "./uploads.js";
import { issueTokens, requireAuth, revokeRefreshToken, rotateRefreshToken } from "./tokens.js";

export const router = Router();

const name = z.string().trim().min(2).max(60);
const email = z.string().trim().toLowerCase().max(254).pipe(z.email());
const newPassword = z.string().min(8).max(100);

const registerBody = z.object({ name, email, password: newPassword });
const loginBody = z.object({ email, password: z.string().min(1).max(100) });
const refreshBody = z.object({ refreshToken: z.string().min(1).max(200) });
const profileBody = z
  .object({
    name: name.optional(),
    phone: z.string().trim().regex(/^\+?[0-9 -]{7,20}$/, "Enter a valid phone number").nullable().optional(),
  })
  .refine((b) => b.name !== undefined || b.phone !== undefined, "Send name or phone");
const passwordBody = z.object({ currentPassword: z.string().min(1).max(100), newPassword });

// Never send the password hash to the client.
const toUser = ({ passwordHash: _, ...user }: User) => user;

// Checked when the email is unknown, so both kinds of failed login take equally long.
const dummyHash = await hashPassword("not a real password");

router.post("/auth/register", async (req, res) => {
  const { password, ...body } = registerBody.parse(req.body ?? {});
  const passwordHash = await hashPassword(password);
  let user: User;
  try {
    user = await prisma.user.create({ data: { ...body, passwordHash } });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      throw new HttpError(409, "EMAIL_TAKEN", "An account with this email already exists");
    }
    throw err;
  }
  res.status(201).json({ data: { user: toUser(user), ...(await issueTokens(user.id)) } });
});

router.post("/auth/login", async (req, res) => {
  const body = loginBody.parse(req.body ?? {});
  const user = await prisma.user.findUnique({ where: { email: body.email } });
  const correct = await verifyPassword(body.password, user?.passwordHash ?? dummyHash);
  if (!user || !correct) throw new HttpError(401, "INVALID_CREDENTIALS", "Email or password is wrong");
  res.json({ data: { user: toUser(user), ...(await issueTokens(user.id)) } });
});

router.post("/auth/refresh", async (req, res) => {
  const { refreshToken } = refreshBody.parse(req.body ?? {});
  res.json({ data: await rotateRefreshToken(refreshToken) });
});

router.post("/auth/logout", async (req, res) => {
  const { refreshToken } = refreshBody.parse(req.body ?? {});
  await revokeRefreshToken(refreshToken);
  res.status(204).end();
});

router.get("/me", requireAuth, (_req, res) => {
  res.json({ data: toUser(res.locals.user) });
});

router.patch("/me", requireAuth, async (req, res) => {
  const data = profileBody.parse(req.body ?? {});
  const user = await prisma.user.update({ where: { id: res.locals.user.id }, data });
  res.json({ data: toUser(user) });
});

router.post("/me/avatar", requireAuth, readImage, async (req, res) => {
  const { id, avatarUrl: old } = res.locals.user;
  const user = await prisma.user.update({ where: { id }, data: { avatarUrl: await saveImage(req) } });
  await deleteImage(old);
  res.json({ data: toUser(user) });
});

router.delete("/me/avatar", requireAuth, async (_req, res) => {
  const { id, avatarUrl: old } = res.locals.user;
  const user = await prisma.user.update({ where: { id }, data: { avatarUrl: null } });
  await deleteImage(old);
  res.json({ data: toUser(user) });
});

router.put("/me/password", requireAuth, async (req, res) => {
  const body = passwordBody.parse(req.body ?? {});
  const { id, passwordHash } = res.locals.user;
  if (!(await verifyPassword(body.currentPassword, passwordHash))) {
    throw new HttpError(400, "WRONG_PASSWORD", "The current password is wrong");
  }
  // Log out every device, then give this one a new pair of tokens.
  await prisma.$transaction([
    prisma.user.update({ where: { id }, data: { passwordHash: await hashPassword(body.newPassword) } }),
    prisma.refreshToken.deleteMany({ where: { userId: id } }),
  ]);
  res.json({ data: await issueTokens(id) });
});
