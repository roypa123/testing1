import { randomUUID } from "node:crypto";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Request, RequestHandler } from "express";
import multer from "multer";
import { HttpError } from "./errors.js";

export const uploadDir = path.resolve(process.env.UPLOAD_DIR ?? "uploads");

// Reads one file from the multipart form field "image".
export const readImage: RequestHandler = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
}).single("image");

// Look at the first bytes instead of trusting the file name or type the client sent.
function imageExtension(data: Buffer) {
  if (data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff]))) return "jpg";
  if (data.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (data.toString("latin1", 0, 4) === "RIFF" && data.toString("latin1", 8, 12) === "WEBP") return "webp";
  return undefined;
}

export async function saveImage(req: Request) {
  if (!req.file) {
    throw new HttpError(400, "VALIDATION_ERROR", "Some values are not valid", [
      { field: "image", message: "Send an image file in the form field 'image'" },
    ]);
  }
  const extension = imageExtension(req.file.buffer);
  if (!extension) throw new HttpError(415, "UNSUPPORTED_IMAGE", "Use a JPG, PNG or WebP image");
  const name = `${randomUUID()}.${extension}`;
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, name), req.file.buffer);
  return `/uploads/${name}`;
}

export async function deleteImage(url: string | null) {
  if (url?.startsWith("/uploads/")) await rm(path.join(uploadDir, path.basename(url)), { force: true });
}

// Uploaded images are stored as "/uploads/...". Answer with the full address the client used,
// so the same data works on localhost, the Android emulator (10.0.2.2) and a real phone.
export const fullImageUrls: RequestHandler = (req, res, next) => {
  const base = `${req.protocol}://${req.get("host")}`;
  res.json = (body) =>
    res.type("json").send(
      JSON.stringify(body, (key, value) =>
        (key === "imageUrl" || key === "avatarUrl") && typeof value === "string" && value.startsWith("/uploads/")
          ? base + value
          : value),
    );
  next();
};
