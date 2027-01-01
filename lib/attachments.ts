import { Directory, File, Paths } from "expo-file-system";

import { decryptAttachment, encryptAttachment, newAttachmentId } from "./vault/attachments-crypto";
import { defaultRandom } from "./vault/crypto";

/** تصاویر پیوست: هر تصویر یک فایل رمزنگاری‌شده (AES-256-GCM با کلید داده) در حافظهٔ خصوصی برنامه است. */
const root = () => {
  const dir = new Directory(Paths.document, "attachments");
  if (!dir.exists) dir.create();
  return dir;
};
const fileOf = (id: string) => new File(root(), `${id}.enc`);
const validId = (id: string) => /^[a-f0-9]{8,64}$/.test(id);

export function writeRaw(id: string, stored: string): void {
  if (!validId(id)) throw new Error("bad id");
  const file = fileOf(id);
  if (file.exists) file.delete();
  file.create();
  file.write(stored);
}

export async function readRaw(id: string): Promise<string | null> {
  if (!validId(id)) return null;
  const file = fileOf(id);
  return file.exists ? file.text() : null;
}

export function saveImage(base64Jpeg: string, dek: Uint8Array): string {
  const id = newAttachmentId(defaultRandom);
  writeRaw(id, encryptAttachment(base64Jpeg, dek, id));
  return id;
}

export async function loadImage(id: string, dek: Uint8Array): Promise<string | null> {
  const raw = await readRaw(id);
  return raw ? decryptAttachment(raw, dek, id) : null;
}

export function removeImage(id: string): void {
  if (!validId(id)) return;
  const file = fileOf(id);
  if (file.exists) file.delete();
}

export function listImageIds(): string[] {
  return root().list().flatMap((entry) => (entry instanceof File && entry.name.endsWith(".enc") ? [entry.name.slice(0, -4)] : []));
}

/** فایل‌هایی که هیچ موردی به آن‌ها اشاره نمی‌کند (مثلاً انصراف از ویرایش) پاک می‌شود. */
export function pruneExcept(keep: Set<string>): void {
  for (const id of listImageIds()) if (!keep.has(id)) removeImage(id);
}

export function removeAllImages(): void {
  const dir = new Directory(Paths.document, "attachments");
  if (dir.exists) dir.delete();
}
