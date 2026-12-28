import { defaultRandom, type RandomBytes } from "./crypto";

export interface GeneratorOptions {
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  /** حذف نویسه‌های شبیه هم: O 0 o l 1 I */
  avoidAmbiguous: boolean;
}

export const DEFAULT_GENERATOR: GeneratorOptions = { length: 16, lower: true, upper: true, digits: true, symbols: true, avoidAmbiguous: true };
export const MIN_LENGTH = 8;
export const MAX_LENGTH = 64;

const SETS = {
  lower: "abcdefghijklmnopqrstuvwxyz",
  upper: "ABCDEFGHIJKLMNOPQRSTUVWXYZ",
  digits: "0123456789",
  symbols: "!@#$%^&*()-_=+[]{};:,.?",
};
const AMBIGUOUS = /[O0oIl1]/g;

/** عدد تصادفیِ بدون سوگیری در بازهٔ [0, max) با نمونه‌گیری ردکننده. */
function randomBelow(max: number, random: RandomBytes): number {
  const limit = 256 - (256 % max);
  for (;;) {
    const byte = random(1)[0];
    if (byte < limit) return byte % max;
  }
}

function pool(options: GeneratorOptions): string[] {
  const keys = (["lower", "upper", "digits", "symbols"] as const).filter((k) => options[k]);
  return keys.map((k) => (options.avoidAmbiguous ? SETS[k].replace(AMBIGUOUS, "") : SETS[k]));
}

export function generatePassword(options: GeneratorOptions, random: RandomBytes = defaultRandom): string {
  const sets = pool(options);
  if (sets.length === 0) throw new Error("حداقل یک نوع نویسه را انتخاب کنید.");
  const length = Math.min(MAX_LENGTH, Math.max(sets.length, options.length));
  const all = sets.join("");
  const chars: string[] = sets.map((set) => set[randomBelow(set.length, random)]);
  while (chars.length < length) chars.push(all[randomBelow(all.length, random)]);
  // بُر زدن فیشر-یتس تا نویسه‌های الزامی در ابتدا نمانند
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomBelow(i + 1, random);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join("");
}
