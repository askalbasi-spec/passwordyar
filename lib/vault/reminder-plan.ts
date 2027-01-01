import { daysUntil, parseDate } from "./dates";
import { findCategory, type CustomCategory } from "./schema";
import type { VaultItem } from "./types";

const LEADS = [30, 7, 0];
const MAX_NOTIFICATIONS = 60;

export interface PlannedReminder { at: Date; lead: number }

/** زمان اعلان‌ها (ساعت ۹ صبح) برای تاریخ‌های انقضا/تمدید؛ فقط آینده. متن اعلان عمداً هیچ عنوان یا اطلاعاتی ندارد. */
export function planReminders(items: VaultItem[], custom: CustomCategory[], now = new Date()): PlannedReminder[] {
  const plans: PlannedReminder[] = [];
  for (const item of items) {
    for (const f of findCategory(item.category, custom).fields) {
      if (!f.expiry) continue;
      const date = parseDate(item.fields[f.key]);
      if (!date) continue;
      for (const lead of LEADS) {
        const at = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() - lead, 9, 0, 0);
        if (at.getTime() > now.getTime() && daysUntil(date, now) <= 400) plans.push({ at, lead });
      }
    }
  }
  return plans.sort((a, b) => a.at.getTime() - b.at.getTime()).slice(0, MAX_NOTIFICATIONS);
}

