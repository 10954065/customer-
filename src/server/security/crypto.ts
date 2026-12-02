import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * AES-256-GCM envelope for secrets at rest (SMS provider credentials, webhook secrets).
 * Format: "v1:<iv b64>:<tag b64>:<ciphertext b64>". The key version prefix allows rotation.
 */
const VERSION = "v1";
const IV_BYTES = 12;

function keyFrom(base64Key: string): Buffer {
  const key = Buffer.from(base64Key, "base64");
  if (key.length !== 32) throw new Error("Encryption key must be 32 bytes (base64)");
  return key;
}

function defaultKey(): string {
  const k = process.env.ENCRYPTION_KEY;
  if (!k) throw new Error("ENCRYPTION_KEY is not configured");
  return k;
}

export function encryptSecret(plaintext: string, base64Key: string = defaultKey()): string {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv("aes-256-gcm", keyFrom(base64Key), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return [VERSION, iv.toString("base64"), tag.toString("base64"), ciphertext.toString("base64")].join(":");
}

export function decryptSecret(envelope: string, base64Key: string = defaultKey()): string {
  const parts = envelope.split(":");
  if (parts.length !== 4 || parts[0] !== VERSION) throw new Error("Unsupported secret envelope");
  const [, ivB64, tagB64, dataB64] = parts;
  const decipher = createDecipheriv("aes-256-gcm", keyFrom(base64Key), Buffer.from(ivB64, "base64"));
  decipher.setAuthTag(Buffer.from(tagB64, "base64"));
  return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64")), decipher.final()]).toString("utf8");
}

export function encryptJson(value: unknown, base64Key?: string): string {
  return encryptSecret(JSON.stringify(value), base64Key);
}

export function decryptJson<T>(envelope: string, base64Key?: string): T {
  return JSON.parse(decryptSecret(envelope, base64Key)) as T;
}

/** URL-safe random token (used for invitation and feedback links). */
export function randomToken(bytes = 32): string {
  return randomBytes(bytes).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ab.length !== bb.length) return false;
  return timingSafeEqual(ab, bb);
}

/** Masks a secret for display: shows only the last 4 characters. */
export function maskSecret(secret: string): string {
  const tail = secret.slice(-4);
  return `••••${tail}`;
}
