const FA = "۰۱۲۳۴۵۶۷۸۹";
const AR = "٠١٢٣٤٥٦٧٨٩";

export const normalizeDigits = (s: string): string =>
  s.replace(/[۰-۹]/g, (d) => String(FA.indexOf(d))).replace(/[٠-٩]/g, (d) => String(AR.indexOf(d)));

/** تبدیل تاریخ جلالی به میلادی (الگوریتم Borkowski). */
export function jalaliToGregorian(jy: number, jm: number, jd: number): [number, number, number] {
  jy += 1595;
  let days = -355668 + 365 * jy + Math.floor(jy / 33) * 8 + Math.floor(((jy % 33) + 3) / 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
  let gy = 400 * Math.floor(days / 146097);
  days %= 146097;
  if (days > 36524) {
    gy += 100 * Math.floor(--days / 36524);
    days %= 36524;
    if (days >= 365) days++;
  }
  gy += 4 * Math.floor(days / 1461);
  days %= 1461;
  if (days > 365) {
    gy += Math.floor((days - 1) / 365);
    days = (days - 1) % 365;
  }
  let gd = days + 1;
  const leap = (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0;
  const months = [0, 31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  let gm = 0;
  for (; gm < 13; gm++) {
    if (gd <= months[gm]) break;
    gd -= months[gm];
  }
  return [gy, gm, gd];
}

/**
 * تاریخ را می‌خواند: «۱۴۰۵/۰۳/۱۰» (جلالی)، «2026-05-31» (میلادی) یا «۱۴۰۸/۰۵» (فقط ماه؛ روز ۲۸ فرض می‌شود).
 * خروجی null یعنی قابل‌تشخیص نیست.
 */
export function parseDate(text: string | undefined): Date | null {
  if (!text) return null;
  const parts = normalizeDigits(text).trim().split(/[/\-.]/).map((p) => Number(p));
  if (parts.length < 2 || parts.length > 3 || parts.some((n) => !Number.isFinite(n) || n <= 0)) return null;
  const [y, m, d = 28] = parts;
  if (m > 12 || d > 31) return null;
  if (y < 1700) {
    if (y < 1200) return null;
    const [gy, gm, gd] = jalaliToGregorian(y, m, d);
    return new Date(Date.UTC(gy, gm - 1, gd));
  }
  return new Date(Date.UTC(y, m - 1, d));
}

export const daysUntil = (date: Date, now = new Date()): number =>
  Math.floor((date.getTime() - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 86400000);
