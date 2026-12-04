import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
  scryptSync,
} from "node:crypto";

import { authSecret } from "@/lib/env";

function key(): Buffer {
  const secret = authSecret();
  if (!secret) {
    throw new Error("AUTH_SECRET is required to store tokens.");
  }
  return scryptSync(secret, "gh-wrapped-v1", 32);
}

export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([
    cipher.update(plain, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, encrypted]).toString("base64url");
}

export function decrypt(payload: string): string {
  const buffer = Buffer.from(payload, "base64url");
  const iv = buffer.subarray(0, 12);
  const tag = buffer.subarray(12, 28);
  const encrypted = buffer.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", key(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString(
    "utf8",
  );
}

export function sha256(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function createCliToken(): string {
  return `ghw_${randomBytes(24).toString("base64url")}`;
}
