import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

/**
 * AES-256-GCM для токенов сторонних сервисов в Supabase. Ключ выводится из
 * секрета приложения и метки, поэтому у каждой интеграции он свой.
 */
function deriveKey(secret: string, label: string): Buffer {
  if (!secret) {
    throw new Error(`Нет секрета для шифрования токенов (${label})`);
  }

  return createHash("sha256").update(`${label}:${secret}`).digest();
}

export function encryptToken(token: string, secret: string, label: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", deriveKey(secret, label), iv);
  const encrypted = Buffer.concat([cipher.update(token, "utf8"), cipher.final()]);

  return [iv, cipher.getAuthTag(), encrypted].map((part) => part.toString("base64url")).join(".");
}

export function decryptToken(payload: string, secret: string, label: string): string {
  const [ivPart, tagPart, dataPart] = payload.split(".");
  if (!ivPart || !tagPart || !dataPart) {
    throw new Error("Token ciphertext is malformed");
  }

  const decipher = createDecipheriv("aes-256-gcm", deriveKey(secret, label), Buffer.from(ivPart, "base64url"));
  decipher.setAuthTag(Buffer.from(tagPart, "base64url"));

  return Buffer.concat([decipher.update(Buffer.from(dataPart, "base64url")), decipher.final()]).toString("utf8");
}
