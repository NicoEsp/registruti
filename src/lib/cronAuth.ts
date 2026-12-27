import crypto from "node:crypto";
import type { NextRequest } from "next/server";

/** El request trae `Authorization: Bearer <secret>`. Para las rutas de /api/cron. */
export function hasBearer(req: NextRequest, secret: string): boolean {
  // Se comparan los hashes: timingSafeEqual exige el mismo largo.
  const hash = (s: string) => crypto.createHash("sha256").update(s).digest();
  return crypto.timingSafeEqual(
    hash(req.headers.get("authorization") ?? ""),
    hash(`Bearer ${secret}`)
  );
}
