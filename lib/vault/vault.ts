import { isWeak } from "./strength";
import type { ItemInput, ItemType, VaultData, VaultItem } from "./types";

export function addItem(vault: VaultData, input: ItemInput, id: string, now = new Date()): VaultData {
  const stamp = now.toISOString();
  return { ...vault, items: [{ ...input, id, createdAt: stamp, updatedAt: stamp }, ...vault.items] };
}

export function updateItem(vault: VaultData, id: string, input: ItemInput, now = new Date()): VaultData {
  return { ...vault, items: vault.items.map((item) => (item.id === id ? { ...item, ...input, id, updatedAt: now.toISOString() } : item)) };
}

export function deleteItem(vault: VaultData, id: string): VaultData {
  return { ...vault, items: vault.items.filter((item) => item.id !== id) };
}

export function toggleFavorite(vault: VaultData, id: string, now = new Date()): VaultData {
  return { ...vault, items: vault.items.map((item) => (item.id === id ? { ...item, favorite: !item.favorite, updatedAt: now.toISOString() } : item)) };
}

export interface SearchFilter {
  query?: string;
  category?: string;
  type?: ItemType | "all";
  favoritesOnly?: boolean;
}

const normalize = (value: string) => value.normalize("NFKC").replace(/\u200c/g, " ").toLowerCase().trim();

/** جست‌وجو فقط در فیلدهای غیرمحرمانه (عنوان، نام کاربری، نشانی، دسته)؛ رمز و شمارهٔ کارت هرگز جست‌وجو نمی‌شود. */
export function searchItems(items: VaultItem[], filter: SearchFilter): VaultItem[] {
  const query = filter.query ? normalize(filter.query) : "";
  return items
    .filter((item) => !filter.favoritesOnly || item.favorite)
    .filter((item) => !filter.type || filter.type === "all" || item.type === filter.type)
    .filter((item) => !filter.category || filter.category === "all" || item.category === filter.category)
    .filter((item) => !query || normalize(`${item.title} ${item.username ?? ""} ${item.url ?? ""} ${item.category} ${item.bank ?? ""}`).includes(query))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.title.localeCompare(b.title, "fa"));
}

export interface HealthReport {
  total: number;
  weak: string[];
  reused: string[][];
  /** درصد امنیت ۰ تا ۱۰۰ */
  score: number;
}

/** رمزهای ضعیف و تکراری؛ فقط روی حساب‌های کاربری. */
export function healthReport(items: VaultItem[]): HealthReport {
  const logins = items.filter((item) => item.type === "login" && item.password);
  const weak = logins.filter((item) => isWeak(item.password ?? "")).map((item) => item.id);
  const groups = new Map<string, string[]>();
  for (const item of logins) groups.set(item.password!, [...(groups.get(item.password!) ?? []), item.id]);
  const reused = [...groups.values()].filter((ids) => ids.length > 1);
  const bad = new Set([...weak, ...reused.flat()]);
  const score = logins.length === 0 ? 100 : Math.round(((logins.length - bad.size) / logins.length) * 100);
  return { total: logins.length, weak, reused, score };
}

/** ادغام فایل واردشده: موارد جدید اضافه می‌شود و در تکراری، تازه‌تر می‌ماند. */
export function mergeVaults(local: VaultData, incoming: VaultData): { vault: VaultData; added: number; updated: number } {
  const byId = new Map(local.items.map((item) => [item.id, item]));
  let added = 0;
  let updated = 0;
  for (const item of incoming.items) {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, item);
      added += 1;
    } else if (item.updatedAt > existing.updatedAt) {
      byId.set(item.id, item);
      updated += 1;
    }
  }
  return { vault: { ...local, items: [...byId.values()] }, added, updated };
}

export const makeId = (random: (n: number) => Uint8Array): string =>
  Array.from(random(12), (b) => b.toString(16).padStart(2, "0")).join("");

export const maskNumber = (value: string): string => {
  const digits = value.replace(/\s/g, "");
  return digits.length <= 4 ? digits : `${"•".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
};

export const formatCard = (value: string): string => value.replace(/\D/g, "").replace(/(.{4})/g, "$1 ").trim();
