import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  decryptSecret,
  encryptSecret,
  parseEncryptionKey,
} from "./token-cipher";

const HEX_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const BASE64_KEY = Buffer.from(HEX_KEY, "hex").toString("base64");

describe("token-cipher", () => {
  it("roundtrips encryption and decryption with a 64-char hex key and base64 32-byte key", () => {
    const secret = "bnet_oauth_token_super_secret_12345";

    const encryptedHex = encryptSecret(secret, `  ${HEX_KEY}  `);
    expect(encryptedHex.startsWith("v1:")).toBe(true);
    expect(encryptedHex.split(":")).toHaveLength(4);
    expect(decryptSecret(encryptedHex, HEX_KEY)).toBe(secret);

    const encryptedB64 = encryptSecret(secret, ` ${BASE64_KEY}\n`);
    expect(decryptSecret(encryptedB64, BASE64_KEY)).toBe(secret);
    expect(decryptSecret(encryptedHex, BASE64_KEY)).toBe(secret);
  });

  it("produces different ciphertexts for identical plaintexts using unique 12-byte IVs", () => {
    const plaintext = "same-token-value";
    const first = encryptSecret(plaintext, HEX_KEY);
    const second = encryptSecret(plaintext, HEX_KEY);

    expect(first).not.toBe(second);
    expect(first.split(":")[1]).not.toBe(second.split(":")[1]);
    expect(decryptSecret(first, HEX_KEY)).toBe(plaintext);
    expect(decryptSecret(second, HEX_KEY)).toBe(plaintext);
  });

  it("throws an error when the authentication tag or ciphertext is tampered with", () => {
    const encrypted = encryptSecret("sensitive-token", HEX_KEY);
    const [version, iv, tag, payload] = encrypted.split(":");

    const tamperedTagBuf = Buffer.from(tag!, "base64");
    tamperedTagBuf[0] = tamperedTagBuf[0]! ^ 0xff;
    const tamperedTag = [
      version,
      iv,
      tamperedTagBuf.toString("base64"),
      payload,
    ].join(":");

    expect(() => decryptSecret(tamperedTag, HEX_KEY)).toThrow(
      /Failed to decrypt secret/i,
    );

    const tamperedPayloadBuf = Buffer.from(payload!, "base64");
    tamperedPayloadBuf[0] = tamperedPayloadBuf[0]! ^ 0x01;
    const tamperedPayload = [
      version,
      iv,
      tag,
      tamperedPayloadBuf.toString("base64"),
    ].join(":");

    expect(() => decryptSecret(tamperedPayload, HEX_KEY)).toThrow(
      /Failed to decrypt secret/i,
    );

    expect(() => decryptSecret("v2:abc:def:ghi", HEX_KEY)).toThrow(
      /Malformed ciphertext/i,
    );
  });

  it("throws a clear error for invalid key lengths or empty key material", () => {
    const shortBase64 = randomBytes(16).toString("base64");
    const longBase64 = randomBytes(48).toString("base64");

    expect(() => parseEncryptionKey("")).toThrow(/empty/i);
    expect(() => parseEncryptionKey("0123456789abcdef")).toThrow(
      /Invalid encryption key length/i,
    );
    expect(() => parseEncryptionKey(shortBase64)).toThrow(
      /Invalid encryption key length.*16 bytes.*32 bytes/i,
    );
    expect(() => parseEncryptionKey(longBase64)).toThrow(
      /Invalid encryption key length.*48 bytes.*32 bytes/i,
    );
    expect(() => parseEncryptionKey("not!valid!key")).toThrow(
      /Invalid encryption key format/i,
    );
  });
});
