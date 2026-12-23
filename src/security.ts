import { z } from "zod";
export const backupLimit = 50_000_000;
export const encryptedLimit = 70_000_000;
export function checkBackupSize(bytes: number, encrypted = false) {
  if (
    !Number.isSafeInteger(bytes) ||
    bytes <= 0 ||
    bytes > (encrypted ? encryptedLimit : backupLimit)
  )
    throw Error("Kopija je prevelika / Backup exceeds size limit");
}
const envelope = z.strictObject({
  format: z.literal("monetra-encrypted"),
  version: z.literal(1),
  kdf: z.literal("PBKDF2-SHA256"),
  iterations: z.literal(600000),
  cipher: z.literal("AES-256-GCM"),
  salt: z.string().length(24),
  iv: z.string().length(16),
  payload: z.string().max(70_000_000),
});
const bytes = (a: Uint8Array) => {
  let out = "";
  for (let i = 0; i < a.length; i += 8192)
    out += String.fromCharCode(...a.subarray(i, i + 8192));
  return btoa(out);
};
const from = (s: string) => {
  const raw = atob(s);
  const result = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) result[i] = raw.charCodeAt(i);
  return result;
};
async function key(password: string, salt: Uint8Array<ArrayBuffer>) {
  if (!crypto.subtle) throw Error("Web Crypto unavailable");
  const material = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    "PBKDF2",
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations: 600000 },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}
const aad = new TextEncoder().encode("Monetra encrypted backup v1");
export async function encryptBackup(json: string, password: string) {
  if (password.length < 12) throw Error("Use at least 12 characters");
  const plain = new TextEncoder().encode(json);
  checkBackupSize(plain.byteLength);
  const salt = crypto.getRandomValues(new Uint8Array(16)),
    iv = crypto.getRandomValues(new Uint8Array(12));
  const cipher = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    await key(password, salt),
    plain,
  );
  const result = JSON.stringify({
    format: "monetra-encrypted",
    version: 1,
    kdf: "PBKDF2-SHA256",
    iterations: 600000,
    cipher: "AES-256-GCM",
    salt: bytes(salt),
    iv: bytes(iv),
    payload: bytes(new Uint8Array(cipher)),
  });
  // The portable envelope is ASCII. Count the final base64 expansion.
  checkBackupSize(result.length, true);
  return result;
}
export const isEncrypted = (json: string) => {
  try {
    return JSON.parse(json)?.format === "monetra-encrypted";
  } catch {
    return false;
  }
};
export async function decryptBackup(json: string, password: string) {
  const e = envelope.parse(JSON.parse(json)),
    salt = from(e.salt),
    iv = from(e.iv);
  if (salt.length !== 16 || iv.length !== 12) throw Error("Invalid envelope");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv, additionalData: aad },
    await key(password, salt),
    from(e.payload),
  );
  checkBackupSize(plain.byteLength);
  return new TextDecoder("utf-8", { fatal: true }).decode(plain);
}
