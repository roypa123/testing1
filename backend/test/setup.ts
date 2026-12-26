import { execSync } from "node:child_process";
import { rmSync } from "node:fs";
import type { AddressInfo } from "node:net";

// Starts the API on a free port with its own seeded database, so tests never touch dev.db.
export async function startApi(dbFile: string) {
  process.env.DATABASE_URL = `file:./${dbFile}`;
  process.env.JWT_SECRET = "test-secret-test-secret-test-secret";
  process.env.ACCESS_TOKEN_TTL = "15m";
  process.env.UPLOAD_DIR = `${dbFile}-uploads`;
  rmSync(dbFile, { force: true });
  execSync("npx prisma migrate deploy", { stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { stdio: "pipe" });

  const { app } = await import("../src/app.js");
  const { prisma } = await import("../src/db.js");
  const { io } = await import("../src/realtime.js");
  const server = app.listen(0);
  io.attach(server);
  await new Promise((resolve) => server.once("listening", resolve));

  return {
    base: `http://localhost:${(server.address() as AddressInfo).port}`,
    prisma,
    stop: async () => {
      server.closeAllConnections();
      await io.close();
      await prisma.$disconnect();
      rmSync(dbFile, { force: true });
      rmSync(process.env.UPLOAD_DIR!, { recursive: true, force: true });
    },
  };
}
