import { gcm } from "@noble/ciphers/aes.js";

import { base64ToBytes, bytesToBase64, defaultRandom, VaultError, type RandomBytes } from "./crypto";

const aad = (id: string) => new TextEncoder().encode(`passwordyar-attachment:${id}`);

/** تصویر (base64) را با کلید داده رمز می‌کند؛ شناسهٔ فایل به‌عنوان AAD بسته می‌شود تا جابه‌جایی فایل‌ها ممکن نباشد. خروجی: base64 از nonce+cipher. */
export function encryptAttachment(base64Image: string, dek: Uint8Array, id: string, random: RandomBytes = defaultRandom): string {
  const nonce = random(12);
  const cipher = gcm(dek, nonce, aad(id)).encrypt(base64ToBytes(base64Image));
  const out = new Uint8Array(nonce.length + cipher.length);
  out.set(nonce);
  out.set(cipher, nonce.length);
  return bytesToBase64(out);
}

export function decryptAttachment(stored: string, dek: Uint8Array, id: string): string {
  const raw = base64ToBytes(stored);
  try {
    return bytesToBase64(gcm(dek, raw.slice(0, 12), aad(id)).decrypt(raw.slice(12)));
  } catch {
    throw new VaultError("invalid-data", "تصویر پیوست خوانده نشد.");
  }
}

/** بازرمزنگاری با کلید دیگر (برای بازیابی پشتیبان روی خزانهٔ دیگر). */
export function reencryptAttachment(stored: string, from: Uint8Array, to: Uint8Array, id: string, random: RandomBytes = defaultRandom): string {
  return encryptAttachment(decryptAttachment(stored, from, id), to, id, random);
}

export const newAttachmentId = (random: RandomBytes = defaultRandom): string =>
  Array.from(random(12), (b) => b.toString(16).padStart(2, "0")).join("");

// ---- بستهٔ پشتیبان (خزانه + تصاویر رمزنگاری‌شده) ----
export interface BackupBundle {
  format: "passwordyar-backup";
  version: 1;
  vault: unknown;
  attachments: Record<string, string>;
}

export const makeBundle = (envelopeText: string, attachments: Record<string, string>): string =>
  JSON.stringify({ format: "passwordyar-backup", version: 1, vault: JSON.parse(envelopeText), attachments } satisfies BackupBundle);

/** هم بستهٔ جدید و هم فایل قدیمی (فقط پاکت خزانه) را می‌خواند. */
export function readBundle(text: string): { envelopeText: string; attachments: Record<string, string> } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new VaultError("invalid-file", "این فایل، پشتیبان پسوردیار نیست.");
  }
  const o = parsed as Partial<BackupBundle> | null;
  if (o && o.format === "passwordyar-backup" && o.version === 1 && o.vault && typeof o.attachments === "object" && o.attachments) {
    const attachments: Record<string, string> = {};
    for (const [id, v] of Object.entries(o.attachments)) if (/^[a-f0-9]{8,64}$/.test(id) && typeof v === "string") attachments[id] = v;
    return { envelopeText: JSON.stringify(o.vault), attachments };
  }
  return { envelopeText: text, attachments: {} };
}
