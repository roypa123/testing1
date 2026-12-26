import { setTimeout as sleep } from "node:timers/promises";
import type { RequestHandler } from "express";
import { z } from "zod";
import { HttpError } from "./errors.js";

const practiceQuery = z.object({
  delay: z.coerce.number().int().min(0).max(10_000).optional(),
  fail: z.coerce.number().int().min(400).max(599).optional(),
});

// Practice mode: add ?delay=2000 to make a request slow, ?fail=500 to make it fail.
export const practiceMode: RequestHandler = async (req, _res, next) => {
  const { delay, fail } = practiceQuery.parse(req.query);
  if (delay) await sleep(delay);
  if (fail) throw new HttpError(fail, "PRACTICE_ERROR", `Practice error with status ${fail}`);
  next();
};
