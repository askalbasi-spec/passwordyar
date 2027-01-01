import type { Ionicons } from "@expo/vector-icons";

export type FieldKind = "text" | "secret" | "multiline" | "date" | "url" | "phone" | "card" | "location";

export interface FieldDef {
  key: string;
  label: string;
  kind: FieldKind;
  /** رمز عبور واقعی؛ در مرکز سلامت بررسی می‌شود (کلید API یا کد بازیابی این‌طور نیست). */
  password?: boolean;
  /** تاریخ انقضا/تمدید؛ برای یادآوری */
  expiry?: boolean;
  /** نشان داده‌شدن هشدار هنگام ورود این فیلد */
  warn?: string;
  /** عنوان بخش (در فرم و نمایش) */
  group?: string;
  /** گزینه‌های پیشنهادی برای انتخاب سریع */
  suggestions?: string[];
}

export interface CategoryDef {
  id: string;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  hint: string;
  fields: FieldDef[];
  warn?: string;
  custom?: boolean;
}

const t = (key: string, label: string): FieldDef => ({ key, label, kind: "text" });
const s = (key: string, label: string, password = false): FieldDef => ({ key, label, kind: "secret", password });
const u = (key: string, label: string): FieldDef => ({ key, label, kind: "url" });
const p = (key: string, label: string): FieldDef => ({ key, label, kind: "phone" });
const d = (key: string, label: string, expiry = false): FieldDef => ({ key, label, kind: "date", expiry });
const m = (key: string, label: string): FieldDef => ({ key, label, kind: "multiline" });
const G = (group: string, f: FieldDef): FieldDef => ({ ...f, group });
const BANKS = ["ملی","ملت","سپه","تجارت","صادرات","پارسیان","پاسارگاد","رفاه","کشاورزی","مسکن","سامان","اقتصاد نوین","شهر","آینده","دی","سینا","صنعت و معدن","توسعه صادرات","قرض‌الحسنه مهر","بلو"];
const secretNote = (key: string, label: string): FieldDef => ({ key, label, kind: "secret" });

export const BUILTIN_CATEGORIES: CategoryDef[] = [
  { id: "email", label: "ایمیل‌ها", icon: "mail", hint: "Gmail، Yahoo، Outlook و ایمیل سازمانی",
    fields: [t("provider", "سرویس‌دهنده"), t("address", "نشانی ایمیل"), s("password", "رمز عبور", true), p("phone", "شماره موبایل بازیابی"), t("recovery", "ایمیل بازیابی"), secretNote("codes", "کدهای بازیابی"), m("note", "یادداشت")] },
  { id: "social", label: "شبکه‌های اجتماعی", icon: "people", hint: "Instagram، X، LinkedIn و …",
    fields: [t("network", "نام شبکه"), u("profile", "نشانی پروفایل"), t("username", "نام کاربری"), s("password", "رمز عبور", true), t("email", "ایمیل متصل"), p("phone", "شماره متصل"), secretNote("codes", "کدهای بازیابی"), m("note", "یادداشت")] },
  { id: "site", label: "سایت‌ها و حساب‌ها", icon: "globe", hint: "حساب سایت‌ها و فروشگاه‌ها",
    fields: [t("site", "نام وب‌سایت"), u("url", "نشانی اینترنتی"), t("username", "نام کاربری"), s("password", "رمز عبور", true), t("email", "ایمیل متصل"), p("phone", "شماره متصل"), d("joined", "تاریخ عضویت"), t("plan", "نوع اشتراک"), d("expires", "تاریخ انقضای اشتراک", true), secretNote("codes", "کدهای بازیابی"), m("note", "یادداشت")] },
  { id: "bank", label: "بانک‌ها", icon: "card", hint: "حساب، کارت، اینترنت بانک و موبایل بانک هر بانک در یک جا",
    warn: "رمز پویا (یک‌بارمصرف) ذخیره نمی‌شود، چون هر بار عوض می‌شود. CVV2 و رمز کارت رمزنگاری می‌شوند و فقط با رمز اصلی شما باز می‌شوند.",
    fields: [
      G("مشخصات حساب", { ...t("bank", "نام بانک"), suggestions: BANKS }), G("مشخصات حساب", t("holder", "نام صاحب حساب / دارندهٔ کارت")), G("مشخصات حساب", t("branch", "نام شعبه")), G("مشخصات حساب", t("branchCode", "شمارهٔ (کد) شعبه")),
      G("مشخصات حساب", t("account", "شمارهٔ حساب")), G("مشخصات حساب", t("sheba", "شمارهٔ شبا")), G("مشخصات حساب", t("customer", "شمارهٔ مشتری")),
      G("کارت بانکی", { key: "number", label: "شمارهٔ کارت", kind: "card" }), G("کارت بانکی", d("expiry", "تاریخ انقضا (مثلاً ۱۴۰۸/۰۵)", true)), G("کارت بانکی", s("cvv2", "CVV2")), G("کارت بانکی", s("pin", "رمز کارت (رمز اول / دوم)")),
      G("اینترنت بانک", u("ibank_url", "نشانی اینترنت بانک")), G("اینترنت بانک", t("ibank_user", "نام کاربری")), G("اینترنت بانک", s("ibank_pass", "رمز ورود", true)), G("اینترنت بانک", t("ibank_auth", "روش احراز هویت")), G("اینترنت بانک", d("ibank_changed", "تاریخ آخرین تغییر رمز")),
      G("موبایل بانک", t("mbank_app", "نام نرم‌افزار")), G("موبایل بانک", t("mbank_user", "نام کاربری")), G("موبایل بانک", s("mbank_pass", "رمز ورود", true)), G("موبایل بانک", p("phone", "موبایل ثبت‌شده در بانک")),
      m("note", "یادداشت")] },
  { id: "messenger", label: "پیام‌رسان‌ها", icon: "chatbubbles", hint: "Telegram، WhatsApp، Signal، ایتا و …",
    fields: [t("app", "نام پیام‌رسان"), p("phone", "شمارهٔ تلفن"), t("username", "نام کاربری"), s("password", "رمز عبور (در صورت وجود)", true), t("recovery", "ایمیل بازیابی"), secretNote("codes", "کدهای بازیابی"), t("twofa", "وضعیت تأیید دومرحله‌ای"), t("devices", "دستگاه‌های متصل"), d("checked", "تاریخ آخرین بررسی امنیتی")] },
  { id: "computer", label: "رایانه و سیستم‌عامل", icon: "desktop", hint: "Windows، Mac، Linux و حساب‌های محلی",
    fields: [t("device", "نام دستگاه"), t("os", "سیستم‌عامل"), t("username", "نام کاربری"), s("password", "رمز ورود", true), s("pin", "پین ویندوز / رمز BitLocker"), t("serial", "شمارهٔ سریال"), m("note", "توضیحات")] },
  { id: "network", label: "اینترنت و شبکه", icon: "wifi", hint: "Wi-Fi، مودم، روتر و تجهیزات شبکه",
    fields: [t("ssid", "نام شبکهٔ Wi-Fi"), s("wifi", "رمز Wi-Fi"), t("security", "نوع رمزنگاری"), t("modem", "نام / مدل مودم"), t("ip", "IP مدیریتی"), t("username", "نام کاربری پنل مدیریت"), s("password", "رمز پنل مدیریت", true), t("serial", "شمارهٔ سریال"), m("note", "توضیحات")] },
  { id: "server", label: "سرورها و هاست", icon: "server", hint: "SSH، FTP، VPS، هاست و کنترل پنل",
    fields: [t("name", "نام سرور"), t("host", "IP یا دامنه"), t("provider", "شرکت ارائه‌دهنده"), t("port", "پورت اتصال"), t("sshUser", "نام کاربری SSH"), s("password", "رمز عبور", true), secretNote("sshKey", "کلید خصوصی SSH"), t("ftpUser", "نام کاربری FTP"), s("ftpPass", "رمز FTP", true), t("panel", "اطلاعات کنترل پنل"), d("expires", "تاریخ انقضای سرویس", true), m("note", "یادداشت فنی")] },
  { id: "cloud", label: "فضای ابری", icon: "cloud", hint: "Google Drive، OneDrive، Dropbox",
    fields: [t("service", "نام سرویس"), t("email", "ایمیل حساب"), t("username", "نام کاربری"), s("password", "رمز عبور", true), u("url", "نشانی ورود"), t("space", "فضای اختصاص‌یافته"), t("plan", "نوع اشتراک"), d("renew", "تاریخ تمدید", true), secretNote("codes", "کدهای بازیابی")] },
  { id: "license", label: "نرم‌افزارها و لایسنس‌ها", icon: "key", hint: "کلید فعال‌سازی، اشتراک و مجوزها",
    fields: [t("name", "نام نرم‌افزار"), t("vendor", "شرکت سازنده"), secretNote("key", "شمارهٔ سریال / License Key"), t("type", "نوع مجوز"), t("email", "ایمیل ثبت‌نام"), d("bought", "تاریخ خرید"), d("expires", "تاریخ انقضا", true), t("devices", "تعداد دستگاه‌های مجاز"), m("note", "یادداشت")] },
  { id: "identity", label: "مدارک هویتی", icon: "id-card", hint: "گذرنامه، شناسنامه، کارت ملی و گواهینامه",
    warn: "تصویر مدارک در این نسخه ذخیره نمی‌شود؛ فقط مشخصات متنی.",
    fields: [t("type", "نوع مدرک"), t("holder", "نام دارنده"), { key: "number", label: "شمارهٔ مدرک", kind: "secret" }, d("issued", "تاریخ صدور"), d("expires", "تاریخ انقضا", true), t("authority", "مرجع صادرکننده"), m("note", "یادداشت")] },
  { id: "document", label: "اسناد و اطلاعات محرمانه", icon: "document-text", hint: "یادداشت امن، کدهای مهم و اطلاعات قراردادها",
    fields: [t("type", "نوع سند"), { key: "body", label: "متن محرمانه", kind: "secret" }, t("level", "درجهٔ اهمیت"), d("remind", "تاریخ یادآوری", true), m("note", "یادداشت")] },
  { id: "smarthome", label: "خانه هوشمند", icon: "home", hint: "قفل هوشمند، دوربین و تجهیزات هوشمند",
    fields: [t("device", "نام دستگاه"), t("type", "نوع دستگاه"), t("maker", "سازنده"), t("ip", "IP دستگاه"), t("username", "نام کاربری"), s("password", "رمز عبور", true), secretNote("code", "کد دسترسی"), u("url", "نشانی پنل مدیریت"), m("note", "توضیحات")] },
  { id: "game", label: "حساب‌های بازی", icon: "game-controller", hint: "Steam، PlayStation، Xbox و بازی‌ها",
    fields: [t("game", "نام بازی"), t("platform", "پلتفرم"), t("id", "شناسهٔ کاربری"), t("email", "ایمیل"), s("password", "رمز عبور", true), secretNote("codes", "کد بازیابی"), d("created", "تاریخ ایجاد"), t("plan", "اطلاعات اشتراک"), d("expires", "تاریخ انقضای اشتراک", true)] },
  { id: "wallet", label: "کیف پول‌های دیجیتال", icon: "wallet", hint: "آدرس عمومی و مشخصات کیف پول",
    warn: "بهتر است فقط آدرس عمومی و مشخصات غیرمحرمانه را ذخیره کنید. عبارت بازیابی (Seed Phrase) و کلید خصوصی دارایی‌ها را کامل در اختیار هر کسی که ببیند می‌گذارد؛ ذخیرهٔ آن‌ها اختیاری و با مسئولیت خودتان است.",
    fields: [t("name", "نام کیف پول"), t("network", "شبکهٔ بلاکچین"), t("address", "آدرس عمومی"), t("type", "نوع کیف پول"), t("accountId", "شناسهٔ حساب"), { key: "seed", label: "عبارت بازیابی (اختیاری و پرخطر)", kind: "secret", warn: "دقت کنید: هر کسی این عبارت را ببیند، دارایی شما را برمی‌دارد." }, m("note", "یادداشت")] },
  { id: "twofa", label: "احراز هویت دومرحله‌ای", icon: "shield-checkmark", hint: "تنظیمات 2FA و کدهای بازیابی",
    fields: [t("service", "نام سرویس"), t("method", "نوع احراز هویت"), p("phone", "شمارهٔ موبایل متصل"), t("app", "اپلیکیشن Authenticator"), secretNote("codes", "کدهای بازیابی"), d("enabled", "تاریخ فعال‌سازی"), m("note", "توضیحات")] },
  { id: "api", label: "کلیدهای API و توسعه", icon: "code-slash", hint: "API Key، Token، SSH Key و دسترسی‌های فنی",
    fields: [t("project", "نام پروژه"), t("service", "نام سرویس"), secretNote("key", "API Key"), secretNote("secret", "API Secret"), secretNote("token", "Access Token"), secretNote("refresh", "Refresh Token"), u("url", "آدرس API"), t("env", "محیط (Development / Production)"), d("created", "تاریخ ایجاد"), d("expires", "تاریخ انقضا", true), m("note", "توضیحات فنی")] },
  { id: "business", label: "اطلاعات کسب‌وکار", icon: "briefcase", hint: "پنل سایت، پیامک، درگاه پرداخت، سامانه‌های مالیاتی و دولتی",
    fields: [t("name", "نام پنل / سامانه"), t("kind", "نوع (پنل سایت، پیامک، درگاه، مالیاتی، دولتی…)"), u("url", "نشانی ورود"), t("username", "نام کاربری"), s("password", "رمز عبور", true), t("owner", "مسئول / ثبت‌کننده"), p("phone", "شمارهٔ متصل"), d("expires", "تاریخ انقضا / تمدید", true), m("note", "یادداشت")] },
  { id: "address", label: "آدرس‌ها", icon: "location", hint: "آدرس اشخاص، شرکت‌ها، دفاتر و مغازه‌ها با موقعیت",
    fields: [{ ...t("kind", "نوع (شخص، شرکت، دفتر، مغازه…)"), suggestions: ["شخص", "شرکت", "دفتر", "مغازه", "کارگاه", "منزل"] }, t("contact", "نام طرف / مسئول"), p("phone", "شمارهٔ تماس"), p("phone2", "شمارهٔ تماس دوم"), t("city", "شهر"), m("address", "نشانی"), t("postal", "کد پستی"), { key: "location", label: "موقعیت مکانی", kind: "location" }, m("note", "یادداشت")] },
];

export const CUSTOM_PREFIX = "custom:";

export interface CustomCategory {
  id: string;
  label: string;
  fields: { key: string; label: string; secret: boolean }[];
}

export function customToDef(c: CustomCategory): CategoryDef {
  return {
    id: c.id,
    label: c.label,
    icon: "apps",
    hint: "مخزن سفارشی",
    custom: true,
    fields: c.fields.map((f): FieldDef => ({ key: f.key, label: f.label, kind: f.secret ? "secret" : "text", password: f.secret && /رمز|pass/i.test(f.label) })),
  };
}

export function allCategories(custom: CustomCategory[] = []): CategoryDef[] {
  return [...BUILTIN_CATEGORIES, ...custom.map(customToDef)];
}

export function findCategory(id: string, custom: CustomCategory[] = []): CategoryDef {
  return allCategories(custom).find((c) => c.id === id) ?? BUILTIN_CATEGORIES.find((c) => c.id === "site")!;
}

/** فیلدهای متنیِ غیرمحرمانه که در جست‌وجو و زیرعنوان استفاده می‌شوند. */
export const isSearchable = (f: FieldDef) => f.kind === "text" || f.kind === "url" || f.kind === "phone" || f.kind === "multiline";

/** «ورودی متنی» کاربر برای ساخت مخزن سفارشی؛ هر خط یک فیلد، با * اول خط برای فیلد محرمانه. */
export function parseCustomFields(text: string): CustomCategory["fields"] {
  const seen = new Set<string>();
  const out: CustomCategory["fields"] = [];
  for (const raw of text.split("\n")) {
    const line = raw.trim();
    if (!line) continue;
    const secret = line.startsWith("*");
    const label = line.replace(/^\*+\s*/, "").trim();
    if (!label) continue;
    let key = `f${out.length + 1}`;
    while (seen.has(key)) key += "x";
    seen.add(key);
    out.push({ key, label, secret });
  }
  return out;
}
