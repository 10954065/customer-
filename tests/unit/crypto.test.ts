import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptJson,
  decryptSecret,
  encryptJson,
  encryptSecret,
  maskSecret,
  safeEqual,
  sha256Hex,
} from "@/server/security/crypto";

const key = randomBytes(32).toString("base64");

describe("secret encryption", () => {
  it("round-trips a secret and never stores plaintext", () => {
    const envelope = encryptSecret("api-key-123", key);
    expect(envelope).not.toContain("api-key-123");
    expect(envelope.startsWith("v1:")).toBe(true);
    expect(decryptSecret(envelope, key)).toBe("api-key-123");
  });

  it("produces a different ciphertext each time (random IV)", () => {
    expect(encryptSecret("same", key)).not.toBe(encryptSecret("same", key));
  });

  it("rejects decryption with the wrong key", () => {
    const envelope = encryptSecret("secret", key);
    const other = randomBytes(32).toString("base64");
    expect(() => decryptSecret(envelope, other)).toThrow();
  });

  it("rejects tampered ciphertext (GCM authentication)", () => {
    const envelope = encryptSecret("secret", key);
    const parts = envelope.split(":");
    const data = Buffer.from(parts[3], "base64");
    data[0] ^= 0xff;
    parts[3] = data.toString("base64");
    expect(() => decryptSecret(parts.join(":"), key)).toThrow();
  });

  it("round-trips JSON credentials", () => {
    const creds = { clientId: "abc", clientSecret: "xyz" };
    expect(decryptJson(encryptJson(creds, key), key)).toEqual(creds);
  });
});

describe("helpers", () => {
  it("masks all but the last 4 characters", () => {
    expect(maskSecret("supersecretvalue")).toBe("••••alue");
  });

  it("compares strings in constant time and handles length mismatch", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("hashes deterministically", () => {
    expect(sha256Hex("x")).toBe(sha256Hex("x"));
    expect(sha256Hex("x")).toHaveLength(64);
  });
});
