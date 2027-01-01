import { daysUntil, parseDate } from "./dates";
import { allCategories, findCategory, isSearchable, type CustomCategory } from "./schema";
import { isWeak } from "./strength";
import type { ItemInput, VaultData, VaultItem } from "./types";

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

export function addCustomCategory(vault: VaultData, category: CustomCategory): VaultData {
  return { ...vault, customCategories: [...vault.customCategories, category] };
}

/** حذف مخزن سفارشی فقط وقتی مورد ندارد. */
export function removeCustomCategory(vault: VaultData, id: string): VaultData {
  if (vault.items.some((i) => i.category === id)) return vault;
  return { ...vault, customCategories: vault.customCategories.filter((c) => c.id !== id) };
}

export interface SearchFilter {
  query?: string;
  category?: string;
  favoritesOnly?: boolean;
}

const normalize = (value: string) => value.normalize("NFKC").replace(/\u200c/g, " ").toLowerCase().trim();

/** جست‌وجو فقط در عنوان و فیلدهای متنیِ غیرمحرمانه؛ رمز، شمارهٔ کارت و فیلدهای محرمانه هرگز جست‌وجو نمی‌شود. */
export function searchItems(items: VaultItem[], filter: SearchFilter, custom: CustomCategory[] = []): VaultItem[] {
  const query = filter.query ? normalize(filter.query) : "";
  const haystack = (item: VaultItem) => {
    const cat = findCategory(item.category, custom);
    const values = cat.fields.filter(isSearchable).map((f) => item.fields[f.key] ?? "");
    return normalize(`${item.title} ${cat.label} ${values.join(" ")}`);
  };
  return items
    .filter((item) => !filter.favoritesOnly || item.favorite)
    .filter((item) => !filter.category || filter.category === "all" || item.category === filter.category)
    .filter((item) => !query || haystack(item).includes(query))
    .sort((a, b) => Number(b.favorite) - Number(a.favorite) || a.title.localeCompare(b.title, "fa"));
}

export interface ExpiryAlert {
  id: string;
  field: string;
  days: number;
}

export interface HealthReport {
  total: number;
  weak: string[];
  reused: string[][];
  /** رمزهایی که بیش از ۱۸۰ روز عوض نشده‌اند */
  old: string[];
  expiring: ExpiryAlert[];
  /** درصد امنیت ۰ تا ۱۰۰ */
  score: number;
}

export const OLD_PASSWORD_DAYS = 180;
export const EXPIRY_WARN_DAYS = 30;

function passwordsOf(item: VaultItem, custom: CustomCategory[]): string[] {
  return findCategory(item.category, custom).fields.filter((f) => f.password && item.fields[f.key]).map((f) => item.fields[f.key]);
}

/** مرکز سلامت: رمز ضعیف، تکراری، قدیمی و تاریخ‌های نزدیک به انقضا. */
export function healthReport(items: VaultItem[], custom: CustomCategory[] = [], now = new Date()): HealthReport {
  const entries = items.flatMap((item) => passwordsOf(item, custom).map((pw) => ({ item, pw })));
  const withPw = [...new Map(entries.map((x) => [x.item.id, x])).values()];
  const weak = [...new Set(entries.filter((x) => isWeak(x.pw)).map((x) => x.item.id))];
  const groups = new Map<string, Set<string>>();
  for (const x of entries) groups.set(x.pw, (groups.get(x.pw) ?? new Set()).add(x.item.id));
  const reused = [...groups.values()].filter((ids) => ids.size > 1).map((ids) => [...ids]);
  const cutoff = now.getTime() - OLD_PASSWORD_DAYS * 86400000;
  const old = withPw.filter((x) => new Date(x.item.updatedAt).getTime() < cutoff).map((x) => x.item.id);
  const expiring: ExpiryAlert[] = [];
  for (const item of items) {
    for (const f of findCategory(item.category, custom).fields) {
      if (!f.expiry) continue;
      const date = parseDate(item.fields[f.key]);
      if (!date) continue;
      const days = daysUntil(date, now);
      if (days <= EXPIRY_WARN_DAYS) expiring.push({ id: item.id, field: f.label, days });
    }
  }
  expiring.sort((a, b) => a.days - b.days);
  const bad = new Set([...weak, ...reused.flat(), ...old]);
  const score = withPw.length === 0 ? 100 : Math.round(((withPw.length - bad.size) / withPw.length) * 100);
  return { total: withPw.length, weak, reused, old, expiring, score };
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
  const known = new Set(local.customCategories.map((c) => c.id));
  const customCategories = [...local.customCategories, ...incoming.customCategories.filter((c) => !known.has(c.id))];
  return { vault: { ...local, items: [...byId.values()], customCategories }, added, updated };
}

export const makeId = (random: (n: number) => Uint8Array): string =>
  Array.from(random(12), (b) => b.toString(16).padStart(2, "0")).join("");

export const maskNumber = (value: string): string => {
  const digits = value.replace(/\s/g, "");
  return digits.length <= 4 ? digits : `${"•".repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
};

export const formatCard = (value: string): string => value.replace(/\D/g, "").replace(/(.{4})/g, "$1 ").trim();

/** زیرعنوان یک مورد: اولین فیلد متنیِ پر. */
export function subtitleOf(item: VaultItem, custom: CustomCategory[] = []): string {
  const cat = findCategory(item.category, custom);
  const card = cat.fields.find((f) => f.kind === "card" && item.fields[f.key]);
  if (card) return maskNumber(item.fields[card.key]);
  const first = cat.fields.find((f) => (f.kind === "text" || f.kind === "url" || f.kind === "phone") && item.fields[f.key]);
  return first ? item.fields[first.key] : "";
}

export const countByCategory = (items: VaultItem[], custom: CustomCategory[] = []) =>
  allCategories(custom).map((c) => ({ category: c, count: items.filter((i) => i.category === c.id).length }));

/** همهٔ رمزهای عبور ذخیره‌شده با شناسهٔ مورد (برای بررسی نشت). */
export function collectPasswords(items: VaultItem[], custom: CustomCategory[] = []): { id: string; pw: string }[] {
  return items.flatMap((item) => passwordsOf(item, custom).map((pw) => ({ id: item.id, pw })));
}
