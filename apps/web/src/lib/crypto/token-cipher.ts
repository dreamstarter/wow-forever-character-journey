import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

const AES_ALGORITHM = "aes-256-gcm";
const EXPECTED_KEY_BYTES = 32;
const IV_BYTES = 12;
const AUTH_TAG_BYTES = 16;
const CIPHERTEXT_PREFIX = "v1";

const HEX_64_PATTERN = /^[0-9a-fA-F]{64}$/;
const BASE64_PATTERN = /^[A-Za-z0-9+/]+={0,2}$/;

/**
 * Parses a 32-byte AES-256 encryption key from either a 64-character hex string
 * or a base64-encoded 32-byte key (after trimming whitespace).
 */
export function parseEncryptionKey(keyMaterial: string): Buffer {
  const trimmed = keyMaterial.trim();
  if (!trimmed) {
    throw new Error(
      "Encryption key material is empty; expected a 64-char hex string or base64-encoded 32-byte key.",
    );
  }

  if (HEX_64_PATTERN.test(trimmed)) {
    return Buffer.from(trimmed, "hex");
  }

  if (!BASE64_PATTERN.test(trimmed)) {
    throw new Error(
      "Invalid encryption key format; expected a 64-char hex string or base64-encoded 32-byte key.",
    );
  }

  const decoded = Buffer.from(trimmed, "base64");
  if (decoded.length !== EXPECTED_KEY_BYTES) {
    throw new Error(
      `Invalid encryption key length: got ${decoded.length} bytes, expected ${EXPECTED_KEY_BYTES} bytes.`,
    );
  }

  return decoded;
}

/**
 * Encrypts a UTF-8 plaintext secret using AES-256-GCM with a random 12-byte IV.
 * Returns `"v1:<iv_b64>:<tag_b64>:<ct_b64>"`.
 */
export function encryptSecret(plaintext: string, keyMaterial: string): string {
  const key = parseEncryptionKey(keyMaterial);
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv(AES_ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return [
    CIPHERTEXT_PREFIX,
    iv.toString("base64"),
    tag.toString("base64"),
    encrypted.toString("base64"),
  ].join(":");
}

function decodeBase64Segment(segment: string, label: string): Buffer {
  if (segment.length > 0 && !BASE64_PATTERN.test(segment)) {
    throw new Error(`Malformed ciphertext: invalid base64 in ${label}.`);
  }
  return Buffer.from(segment, "base64");
}

/**
 * Decrypts a secret produced by `encryptSecret` (`"v1:<iv_b64>:<tag_b64>:<ct_b64>"`)
 * and verifies the 16-byte GCM authentication tag.
 */
export function decryptSecret(ciphertext: string, keyMaterial: string): string {
  const key = parseEncryptionKey(keyMaterial);
  const parts = ciphertext.split(":");

  if (parts.length !== 4 || parts[0] !== CIPHERTEXT_PREFIX) {
    throw new Error(
      `Malformed ciphertext: expected "${CIPHERTEXT_PREFIX}:<iv>:<tag>:<data>" format.`,
    );
  }

  const [, ivB64, tagB64, ctB64] = parts;
  if (!ivB64 || !tagB64) {
    throw new Error("Malformed ciphertext: missing IV or authentication tag.");
  }

  const iv = decodeBase64Segment(ivB64, "IV");
  if (iv.length !== IV_BYTES) {
    throw new Error(
      `Malformed ciphertext: IV must be ${IV_BYTES} bytes, got ${iv.length}.`,
    );
  }

  const tag = decodeBase64Segment(tagB64, "authentication tag");
  if (tag.length !== AUTH_TAG_BYTES) {
    throw new Error(
      `Malformed ciphertext: authentication tag must be ${AUTH_TAG_BYTES} bytes, got ${tag.length}.`,
    );
  }

  const encrypted = decodeBase64Segment(ctB64 ?? "", "payload");

  try {
    const decipher = createDecipheriv(AES_ALGORITHM, key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([
      decipher.update(encrypted),
      decipher.final(),
    ]);
    return decrypted.toString("utf8");
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`Failed to decrypt secret: ${reason}`);
  }
}
