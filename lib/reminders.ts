import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

import { planReminders } from "./vault/reminder-plan";
import type { CustomCategory } from "./vault/schema";
import type { VaultItem } from "./vault/types";

const CHANNEL = "passwordyar-reminders";
export function setupNotificationHandler(): void {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

async function ensurePermission(): Promise<boolean> {
  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync(CHANNEL, { name: "یادآوری تاریخ‌ها", importance: Notifications.AndroidImportance.HIGH, lockscreenVisibility: Notifications.AndroidNotificationVisibility.SECRET });
  }
  let perm = await Notifications.getPermissionsAsync();
  if (!perm.granted && perm.canAskAgain) perm = await Notifications.requestPermissionsAsync();
  return perm.granted;
}

/** همهٔ یادآوری‌های قبلی را پاک و دوباره برنامه‌ریزی می‌کند. */
export async function syncReminders(items: VaultItem[], custom: CustomCategory[], enabled: boolean): Promise<void> {
  try {
    await Notifications.cancelAllScheduledNotificationsAsync();
    if (!enabled) return;
    const plans = planReminders(items, custom);
    if (plans.length === 0 || !(await ensurePermission())) return;
    for (const plan of plans) {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: "پسوردیار",
          body: plan.lead === 0 ? "امروز تاریخ انقضا یا تمدید یکی از موارد خزانه است." : `${plan.lead.toLocaleString("fa-IR")} روز تا تاریخ انقضا یا تمدید یکی از موارد خزانه مانده است.`,
        },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: plan.at, channelId: CHANNEL },
      });
    }
  } catch {
    // یادآوری اختیاری است و نباید برنامه را مختل کند.
  }
}
