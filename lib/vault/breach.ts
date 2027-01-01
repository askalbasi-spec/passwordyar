import { sha1 } from "@noble/hashes/legacy.js";

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("").toUpperCase();

/** SHA-1 رمز؛ فقط ۵ نویسهٔ اول به سرویس فرستاده می‌شود (k-anonymity)، نه خود رمز. */
export const passwordHash = (password: string) => hex(sha1(new TextEncoder().encode(password)));

export const splitHash = (h: string) => ({ prefix: h.slice(0, 5), suffix: h.slice(5) });

/** تعداد دفعات دیده‌شدن در نشت‌ها از پاسخ متنی سرویس «SUFFIX:COUNT» */
export function countInRange(body: string, suffix: string): number {
  for (const line of body.split(/\r?\n/)) {
    const [s, c] = line.trim().split(":");
    if (s && s.toUpperCase() === suffix) return Number(c) || 0;
  }
  return 0;
}

export type Fetcher = (url: string) => Promise<string>;

const defaultFetch: Fetcher = async (url) => {
  const res = await fetch(url, { headers: { "Add-Padding": "true" } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.text();
};

/** شمارش نشت برای چند رمز؛ هر پیشوند فقط یک‌بار درخواست می‌شود. */
export async function checkBreaches(passwords: string[], fetcher: Fetcher = defaultFetch): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  const cache = new Map<string, string>();
  for (const pw of new Set(passwords)) {
    const { prefix, suffix } = splitHash(passwordHash(pw));
    if (!cache.has(prefix)) cache.set(prefix, await fetcher(`https://api.pwnedpasswords.com/range/${prefix}`));
    result.set(pw, countInRange(cache.get(prefix)!, suffix));
  }
  return result;
}
