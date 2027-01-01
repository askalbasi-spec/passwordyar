import { gcm } from "@noble/ciphers/aes.js";
import { sha256 } from "@noble/hashes/sha2.js";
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

export function parseEnvelope(text: string): AnyEnvelope {
  let envelope: AnyEnvelope;
  try {
    envelope = JSON.parse(text) as VaultEnvelope;
  } catch {
    throw new VaultError("invalid-file", "این فایل، گاوصندوق پسوردیار نیست.");
  }
  const version = (envelope as { version?: unknown } | null)?.version;
  const wrap = (envelope as { wrap?: WrapBox } | null)?.wrap;
  if (
    !envelope || envelope.format !== FORMAT || (version !== 1 && version !== 2) || (version === 2 && (!wrap || typeof wrap.nonce !== "string" || typeof wrap.data !== "string")) || envelope.kdf !== "scrypt" ||
    typeof envelope.salt !== "string" || typeof envelope.nonce !== "string" || typeof envelope.data !== "string" ||
    !Number.isInteger(envelope.N) || !Number.isInteger(envelope.r) || !Number.isInteger(envelope.p) ||
    envelope.N > 2 ** 17 || envelope.N < 2 ** 10 || envelope.r > 16 || envelope.p > 4
  ) {
    throw new VaultError("invalid-file", "این فایل، گاوصندوق پسوردیار نیست.");
  }
  return envelope;
}

export function decryptWithKey(envelope: { nonce: string; data: string }, key: Uint8Array): string {
  try {
    const plain = gcm(key, base64ToBytes(envelope.nonce)).decrypt(base64ToBytes(envelope.data));
    return new TextDecoder().decode(plain);
  } catch {
    throw new VaultError("wrong-password", "رمز اصلی نادرست است یا فایل آسیب دیده است.");
  }
}

export function headerOf(envelope: AnyEnvelope): KdfHeader {
  return { salt: base64ToBytes(envelope.salt), N: envelope.N, r: envelope.r, p: envelope.p };
}

export interface WrapBox { nonce: string; data: string }

/** نسخهٔ ۲: داده با «کلید داده» (DEK) رمز می‌شود؛ DEK با کلیدِ مشتق‌شده از رمز اصلی (و اختیاری کلید بازیابی) بسته‌بندی می‌شود. */
export interface VaultEnvelopeV2 {
  format: typeof FORMAT;
  version: 2;
  kdf: "scrypt";
  N: number;
  r: number;
  p: number;
  salt: string;
  wrap: WrapBox;
  recovery?: WrapBox;
  nonce: string;
  data: string;
}

export type AnyEnvelope = VaultEnvelope | VaultEnvelopeV2;

/** وضعیت کلیدها در حافظه هنگام باز بودن گاوصندوق. */
export interface KeyState {
  dek: Uint8Array;
  header: KdfHeader;
  wrap: WrapBox;
  recovery?: WrapBox;
}

const WRAP_AAD = new TextEncoder().encode("passwordyar-wrap-v1");

export const newDek = (random: RandomBytes = defaultRandom): Uint8Array => random(32);

export function wrapKey(kek: Uint8Array, dek: Uint8Array, random: RandomBytes = defaultRandom): WrapBox {
  const nonce = random(12);
  return { nonce: bytesToBase64(nonce), data: bytesToBase64(gcm(kek, nonce, WRAP_AAD).encrypt(dek)) };
}

export function unwrapKey(kek: Uint8Array, box: WrapBox): Uint8Array {
  try {
    return gcm(kek, base64ToBytes(box.nonce), WRAP_AAD).decrypt(base64ToBytes(box.data));
  } catch {
    throw new VaultError("wrong-password", "رمز اصلی یا کلید بازیابی نادرست است.");
  }
}

export function sealV2(plain: string, state: KeyState, random: RandomBytes = defaultRandom): VaultEnvelopeV2 {
  const nonce = random(12);
  const data = gcm(state.dek, nonce).encrypt(new TextEncoder().encode(plain));
  return {
    format: FORMAT, version: 2, kdf: "scrypt", N: state.header.N, r: state.header.r, p: state.header.p,
    salt: bytesToBase64(state.header.salt), wrap: state.wrap, recovery: state.recovery,
    nonce: bytesToBase64(nonce), data: bytesToBase64(data),
  };
}

export function decryptV2(env: VaultEnvelopeV2, dek: Uint8Array): string {
  return decryptWithKey(env, dek);
}

/** گاوصندوق نسخهٔ ۱ را با همان کلید مشتق‌شده به نسخهٔ ۲ ارتقا می‌دهد (رمز اصلی لازم نیست). */
export function upgradeV1(env: VaultEnvelope, kek: Uint8Array, random: RandomBytes = defaultRandom): { env: VaultEnvelopeV2; state: KeyState; plain: string } {
  const plain = decryptWithKey(env, kek);
  const state: KeyState = { dek: newDek(random), header: headerOf(env), wrap: { nonce: "", data: "" } };
  state.wrap = wrapKey(kek, state.dek, random);
  return { env: sealV2(plain, state, random), state, plain };
}

export const stateOfV2 = (env: VaultEnvelopeV2, dek: Uint8Array): KeyState => ({ dek, header: headerOf(env), wrap: env.wrap, recovery: env.recovery });

/** رمز اصلی → کلید → باز کردن (هر دو نسخه). */
export async function openEnvelope(envelope: AnyEnvelope, password: string, random: RandomBytes = defaultRandom): Promise<{ state: KeyState; plain: string; upgraded?: VaultEnvelopeV2 }> {
  const kek = await deriveKey(password, base64ToBytes(envelope.salt), envelope);
  if (envelope.version === 1) {
    const up = upgradeV1(envelope, kek, random);
    return { state: up.state, plain: up.plain, upgraded: up.env };
  }
  const dek = unwrapKey(kek, envelope.wrap);
  return { state: stateOfV2(envelope, dek), plain: decryptV2(envelope, dek) };
}

// ---- کلید بازیابی ----
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const RECOVERY_BYTES = 20;

export const newRecoveryBytes = (random: RandomBytes = defaultRandom) => random(RECOVERY_BYTES);

export function encodeRecoveryKey(bytes: Uint8Array): string {
  let bits = 0, value = 0, out = "";
  for (const b of bytes) {
    value = (value << 8) | b;
    bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  return out.replace(/(.{4})/g, "$1-").replace(/-$/, "");
}

export function decodeRecoveryKey(text: string): Uint8Array | null {
  const clean = text.toUpperCase().replace(/[^A-Z2-7]/g, "");
  if (clean.length !== 32) return null;
  let bits = 0, value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    value = (value << 5) | B32.indexOf(ch);
    bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Uint8Array.from(out);
}

export const recoveryKek = (bytes: Uint8Array): Uint8Array =>
  sha256(Uint8Array.from([...new TextEncoder().encode("passwordyar-recovery-v1"), ...bytes]));

/** باز کردن با کلید بازیابی (نیازی به scrypt نیست؛ کلید ۱۶۰ بیتی است). */
export function openWithRecovery(envelope: AnyEnvelope, recoveryText: string): { state: KeyState; plain: string } {
  const bytes = decodeRecoveryKey(recoveryText);
  if (!bytes || envelope.version !== 2 || !envelope.recovery) throw new VaultError("wrong-password", "کلید بازیابی نادرست است یا برای این گاوصندوق ساخته نشده.");
  const dek = unwrapKey(recoveryKek(bytes), envelope.recovery);
  return { state: stateOfV2(envelope, dek), plain: decryptV2(envelope, dek) };
}
