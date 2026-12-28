export type ItemType = "login" | "note" | "card";

export const CATEGORIES = ["عمومی", "بانک", "شبکه اجتماعی", "ایمیل", "کار", "خرید", "سایر"] as const;
export type Category = (typeof CATEGORIES)[number];

export const ITEM_TYPE_LABEL: Record<ItemType, string> = { login: "حساب کاربری", note: "یادداشت امن", card: "کارت بانکی" };

/** یک مورد در گاوصندوق؛ فیلدهای هر نوع اختیاری‌اند. */
export interface VaultItem {
  id: string;
  type: ItemType;
  title: string;
  category: string;
  favorite: boolean;
  // حساب کاربری
  username?: string;
  password?: string;
  url?: string;
  // یادداشت امن
  text?: string;
  // کارت بانکی
  bank?: string;
  holder?: string;
  number?: string;
  expiry?: string;
  cvv2?: string;
  pin?: string;
  sheba?: string;
  // مشترک
  note?: string;
  createdAt: string;
  updatedAt: string;
}

export type ItemInput = Omit<VaultItem, "id" | "createdAt" | "updatedAt">;

export interface VaultData {
  version: 1;
  items: VaultItem[];
}

export const emptyVault = (): VaultData => ({ version: 1, items: [] });

const str = (v: unknown): string | undefined => (typeof v === "string" ? v : undefined);

/** داده را پس از رمزگشایی اعتبارسنجی می‌کند؛ ورودی نامعتبر null می‌دهد. */
export function migrateVault(raw: unknown): VaultData | null {
  if (!raw || typeof raw !== "object") return null;
  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.items)) return null;
  const items: VaultItem[] = [];
  for (const entry of record.items) {
    if (!entry || typeof entry !== "object") continue;
    const e = entry as Record<string, unknown>;
    if (typeof e.id !== "string" || (e.type !== "login" && e.type !== "note" && e.type !== "card")) continue;
    const now = new Date().toISOString();
    items.push({
      id: e.id,
      type: e.type,
      title: str(e.title) ?? "",
      category: str(e.category) ?? "عمومی",
      favorite: e.favorite === true,
      username: str(e.username),
      password: str(e.password),
      url: str(e.url),
      text: str(e.text),
      bank: str(e.bank),
      holder: str(e.holder),
      number: str(e.number),
      expiry: str(e.expiry),
      cvv2: str(e.cvv2),
      pin: str(e.pin),
      sheba: str(e.sheba),
      note: str(e.note),
      createdAt: str(e.createdAt) ?? now,
      updatedAt: str(e.updatedAt) ?? now,
    });
  }
  return { version: 1, items };
}
