import { gcm } from "@noble/ciphers/aes.js";
import { scryptAsync } from "@noble/hashes/scrypt.js";

/**
 * گاوصندوق: scrypt (مشتق‌سازی کلید از رمز اصلی) + AES-256-GCM.
 * GCM اصالت را هم تضمین می‌کند؛ رمز اشتباه یا فایل دستکاری‌شده هرگز باز نمی‌شود.
 * کلید فقط در حافظه می‌ماند و با قفل‌شدن پاک می‌شود. رمز اصلی هیچ‌جا ذخیره نمی‌شود.
 */
const FORMAT = "passwordyar-vault";
export const KDF = { N: 2 ** 15, r: 8, p: 1, dkLen: 32 } as const;
export const MIN_MASTER_LENGTH = 8;

export type RandomBytes = (length: number) => Uint8Array;

export interface VaultEnvelope {
  format: typeof FORMAT;
  version: 1;
  kdf: "scrypt";
  N: number;
  r: number;
  p: number;
  salt: string;
  nonce: string;
  data: string;
}

export class VaultError extends Error {
  constructor(public code: "weak-password" | "invalid-file" | "wrong-password" | "invalid-data", message: string) {
    super(message);
  }
}

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

export function bytesToBase64(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += ALPHABET[(triple >> 18) & 63] + ALPHABET[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? ALPHABET[(triple >> 6) & 63] : "=";
    out += i + 2 < bytes.length ? ALPHABET[triple & 63] : "=";
  }
  return out;
}

export function base64ToBytes(text: string): Uint8Array {
  const clean = text.replace(/[^A-Za-z0-9+/]/g, "");
  const out: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const chunk = [0, 1, 2, 3].map((k) => (i + k < clean.length ? ALPHABET.indexOf(clean[i + k]) : 0));
    const triple = (chunk[0] << 18) | (chunk[1] << 12) | (chunk[2] << 6) | chunk[3];
    out.push((triple >> 16) & 255);
    if (i + 2 < clean.length) out.push((triple >> 8) & 255);
    if (i + 3 < clean.length) out.push(triple & 255);
  }
  return Uint8Array.from(out);
}

export function defaultRandom(length: number): Uint8Array {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const Crypto = require("expo-crypto") as typeof import("expo-crypto");
  return Crypto.getRandomBytes(length);
}

export async function deriveKey(password: string, salt: Uint8Array, params: { N: number; r: number; p: number } = KDF): Promise<Uint8Array> {
  return scryptAsync(new TextEncoder().encode(password.normalize("NFKC")), salt, { N: params.N, r: params.r, p: params.p, dkLen: KDF.dkLen, asyncTick: 8 });
}

export interface KdfHeader { salt: Uint8Array; N: number; r: number; p: number }

export function newKdfHeader(random: RandomBytes = defaultRandom, params: { N: number; r: number; p: number } = KDF): KdfHeader {
  return { salt: random(16), N: params.N, r: params.r, p: params.p };
}

/** با کلیدِ از‌پیش‌مشتق‌شده رمزگذاری می‌کند؛ برای هر ذخیره nonce تازه می‌سازد. */
export function encryptWithKey(plain: string, key: Uint8Array, header: KdfHeader, random: RandomBytes = defaultRandom): VaultEnvelope {
  const nonce = random(12);
  const cipher = gcm(key, nonce).encrypt(new TextEncoder().encode(plain));
  return {
    format: FORMAT,
    version: 1,
    kdf: "scrypt",
    N: header.N,
    r: header.r,
    p: header.p,
    salt: bytesToBase64(header.salt),
    nonce: bytesToBase64(nonce),
    data: bytesToBase64(cipher),
  };
}

export function parseEnvelope(text: string): VaultEnvelope {
  let envelope: VaultEnvelope;
  try {
    envelope = JSON.parse(text) as VaultEnvelope;
  } catch {
    throw new VaultError("invalid-file", "این فایل، گاوصندوق پسوردیار نیست.");
  }
  if (
    !envelope || envelope.format !== FORMAT || envelope.version !== 1 || envelope.kdf !== "scrypt" ||
    typeof envelope.salt !== "string" || typeof envelope.nonce !== "string" || typeof envelope.data !== "string" ||
    !Number.isInteger(envelope.N) || !Number.isInteger(envelope.r) || !Number.isInteger(envelope.p) ||
    envelope.N > 2 ** 17 || envelope.N < 2 ** 10 || envelope.r > 16 || envelope.p > 4
  ) {
    throw new VaultError("invalid-file", "این فایل، گاوصندوق پسوردیار نیست.");
  }
  return envelope;
}

export function decryptWithKey(envelope: VaultEnvelope, key: Uint8Array): string {
  try {
    const plain = gcm(key, base64ToBytes(envelope.nonce)).decrypt(base64ToBytes(envelope.data));
    return new TextDecoder().decode(plain);
  } catch {
    throw new VaultError("wrong-password", "رمز اصلی نادرست است یا فایل آسیب دیده است.");
  }
}

export function headerOf(envelope: VaultEnvelope): KdfHeader {
  return { salt: base64ToBytes(envelope.salt), N: envelope.N, r: envelope.r, p: envelope.p };
}

/** رمز اصلی را به کلید تبدیل و گاوصندوق را باز می‌کند. */
export async function openEnvelope(envelope: VaultEnvelope, password: string): Promise<{ key: Uint8Array; plain: string }> {
  const key = await deriveKey(password, base64ToBytes(envelope.salt), envelope);
  return { key, plain: decryptWithKey(envelope, key) };
}
