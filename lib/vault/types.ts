import type { CustomCategory } from "./schema";

/** یک مورد در خزانه؛ فیلدها بر اساس تعریف دسته (schema) تعیین می‌شوند. */
export interface VaultItem {
  id: string;
  category: string;
  title: string;
  favorite: boolean;
  fields: Record<string, string>;
  /** شناسهٔ تصاویر پیوست (حداکثر ۳)؛ خود تصاویر رمزنگاری‌شده در فایل جداگانه ذخیره می‌شوند. */
  images?: string[];
  createdAt: string;
  updatedAt: string;
}

export type ItemInput = Omit<VaultItem, "id" | "createdAt" | "updatedAt">;

export interface VaultData {
  version: 2;
  items: VaultItem[];
  customCategories: CustomCategory[];
}

export const MAX_IMAGES = 3;

export const emptyVault = (): VaultData => ({ version: 2, items: [], customCategories: [] });

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

const BANK_MAP: Record<string, Record<string, string>> = {
  card: {},
  ibank: { url: "ibank_url", username: "ibank_user", password: "ibank_pass", auth: "ibank_auth", changed: "ibank_changed" },
  mbank: { app: "mbank_app", username: "mbank_user", password: "mbank_pass" },
};

/** کارت/اینترنت بانک/موبایل بانک جدا از نسخه‌های قبل → یک مخزن «بانک‌ها». */
function mergeBankCategory(category: string, fields: Record<string, string>): { category: string; fields: Record<string, string> } {
  const map = BANK_MAP[category];
  if (!map) return { category, fields };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(fields)) {
    if (k === "accounts") out.note = [out.note ?? fields.note, `حساب‌های مرتبط: ${v}`].filter(Boolean).join("\n");
    else if (k === "status" || k === "installed") out.note = [out.note ?? fields.note, `${k === "status" ? "وضعیت" : "تاریخ نصب"}: ${v}`].filter(Boolean).join("\n");
    else out[map[k] ?? k] = v;
  }
  return { category: "bank", fields: out };
}

function cleanImages(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const ids = raw.filter((x): x is string => typeof x === "string" && /^[a-f0-9]{8,64}$/.test(x)).slice(0, MAX_IMAGES);
  return ids.length ? ids : undefined;
}

function cleanFields(raw: unknown): Record<string, string> {
  const out: Record<string, string> = {};
  if (raw && typeof raw === "object") for (const [k, v] of Object.entries(raw as Record<string, unknown>)) if (typeof v === "string" && v !== "") out[k] = v;
  return out;
}

/** ورودی نسخهٔ ۱ (login/note/card) را به مدل جدید تبدیل می‌کند. CVV2 و رمز کارت حفظ می‌شود. */
function fromV1(e: Record<string, unknown>, now: string): VaultItem | null {
  if (typeof e.id !== "string") return null;
  const pick = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, str(e[k])]).filter(([, v]) => v)) as Record<string, string>;
  let category: string;
  let fields: Record<string, string>;
  if (e.type === "login") { category = "site"; fields = { ...pick(["username", "password", "url"]), ...(str(e.note) ? { note: str(e.note)! } : {}) }; }
  else if (e.type === "note") { category = "document"; fields = { ...(str(e.text) ? { body: str(e.text)! } : {}), ...(str(e.note) ? { note: str(e.note)! } : {}) }; }
  else if (e.type === "card") { category = "bank"; fields = { ...pick(["bank", "holder", "number", "expiry", "cvv2", "pin", "sheba"]), ...(str(e.note) ? { note: str(e.note)! } : {}) }; }
  else return null;
  return { id: e.id, category, title: str(e.title) ?? "", favorite: e.favorite === true, fields, createdAt: str(e.createdAt) ?? now, updatedAt: str(e.updatedAt) ?? now };
}

/** داده را پس از رمزگشایی اعتبارسنجی می‌کند؛ ورودی نامعتبر null می‌دهد. */
export function migrateVault(raw: unknown): VaultData | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.items)) return null;
  const now = new Date().toISOString();
  const items: VaultItem[] = [];
  for (const entry of record.items) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (record.version === 2) {
      if (typeof e.id !== "string" || typeof e.category !== "string") continue;
      const merged = mergeBankCategory(e.category, cleanFields(e.fields));
      items.push({ id: e.id, category: merged.category, title: str(e.title) ?? "", favorite: e.favorite === true, fields: merged.fields, images: cleanImages(e.images), createdAt: str(e.createdAt) ?? now, updatedAt: str(e.updatedAt) ?? now });
    } else {
      const item = fromV1(e, now);
      if (item) items.push(item);
    }
  }
  const customCategories: CustomCategory[] = [];
  if (Array.isArray(record.customCategories)) {
    for (const c of record.customCategories) {
      if (!c || typeof c !== "object") continue;
      const cc = c as Record<string, unknown>;
      if (typeof cc.id !== "string" || typeof cc.label !== "string" || !Array.isArray(cc.fields)) continue;
      const fields = cc.fields.flatMap((f) => {
        const ff = f as Record<string, unknown>;
        return ff && typeof ff.key === "string" && typeof ff.label === "string" ? [{ key: ff.key, label: ff.label, secret: ff.secret === true }] : [];
      });
      customCategories.push({ id: cc.id, label: cc.label, fields });
    }
  }
  return { version: 2, items, customCategories };
}
