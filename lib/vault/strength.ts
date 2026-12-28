export type StrengthLevel = 0 | 1 | 2 | 3 | 4;

export interface Strength {
  level: StrengthLevel;
  bits: number;
  label: string;
}

const COMMON = ["password", "123456", "12345678", "123456789", "qwerty", "abc123", "111111", "iloveyou", "admin", "letmein", "welcome", "654321", "000000", "1234", "12345", "123123", "password1", "qwerty123", "1q2w3e", "zaq12wsx", "pass", "login", "master", "dragon", "monkey", "football", "ایران", "سلام"];
const SEQUENCES = ["abcdefghijklmnopqrstuvwxyz", "qwertyuiopasdfghjklzxcvbnm", "0123456789", "9876543210", "zyxwvutsrqponmlkjihgfedcba"];

function poolSize(password: string): number {
  let pool = 0;
  if (/[a-z]/.test(password)) pool += 26;
  if (/[A-Z]/.test(password)) pool += 26;
  if (/[0-9]/.test(password)) pool += 10;
  if (/[^a-zA-Z0-9]/.test(password)) pool += 33;
  return pool;
}

/** برآورد ساده از آنتروپی با کسر برای الگوهای قابل‌حدس؛ فقط راهنما است. */
export function estimateStrength(password: string): Strength {
  if (!password) return { level: 0, bits: 0, label: "—" };
  const lower = password.toLowerCase();
  let bits = password.length * Math.log2(Math.max(poolSize(password), 2));
  if (COMMON.some((word) => lower === word)) bits = Math.min(bits, 10);
  else if (COMMON.some((word) => lower.includes(word) && word.length >= 4)) bits -= 14;
  // تکرار یک نویسه (aaaaaa)
  const unique = new Set(password).size;
  if (unique <= Math.max(2, Math.floor(password.length / 4))) bits = Math.min(bits, unique * 6);
  // دنباله‌های کیبورد یا حروف/ارقام پشت‌سرهم
  for (const seq of SEQUENCES) {
    for (let i = 0; i + 4 <= seq.length; i++) if (lower.includes(seq.slice(i, i + 4))) { bits -= 8; break; }
  }
  bits = Math.max(0, Math.round(bits));
  const level: StrengthLevel = bits < 28 ? 0 : bits < 45 ? 1 : bits < 60 ? 2 : bits < 80 ? 3 : 4;
  const label = ["خیلی ضعیف", "ضعیف", "متوسط", "قوی", "خیلی قوی"][level];
  return { level, bits, label };
}

export const isWeak = (password: string) => estimateStrength(password).level <= 1;
