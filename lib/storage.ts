import AsyncStorage from "@react-native-async-storage/async-storage";

export const VAULT_KEY = "pyar.vault.v1";
export const PREFS_KEY = "pyar.prefs.v1";

export interface Prefs {
  autoLockSeconds: number; // 0 = بلافاصله پس از خروج از برنامه
  clipboardSeconds: number;
  biometric: boolean;
  failedAttempts: number;
  lockUntil: number; // epoch ms
  profileName: string;
  reminders: boolean;
  allowScreenshots: boolean;
}

export const DEFAULT_PREFS: Prefs = { autoLockSeconds: 30, clipboardSeconds: 30, biometric: false, failedAttempts: 0, lockUntil: 0, profileName: "", reminders: true, allowScreenshots: false };

export async function loadPrefs(): Promise<Prefs> {
  try {
    const raw = await AsyncStorage.getItem(PREFS_KEY);
    return raw ? { ...DEFAULT_PREFS, ...(JSON.parse(raw) as Partial<Prefs>) } : DEFAULT_PREFS;
  } catch {
    return DEFAULT_PREFS;
  }
}

export const savePrefs = (prefs: Prefs) => AsyncStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
export const loadVaultText = () => AsyncStorage.getItem(VAULT_KEY);
export const saveVaultText = (text: string) => AsyncStorage.setItem(VAULT_KEY, text);
export const AVATAR_KEY = "pyar.avatar.v1";
export const loadAvatar = () => AsyncStorage.getItem(AVATAR_KEY).catch(() => null);
export const saveAvatar = (base64: string | null) => (base64 ? AsyncStorage.setItem(AVATAR_KEY, base64) : AsyncStorage.removeItem(AVATAR_KEY));
export const clearAll = () => AsyncStorage.multiRemove([VAULT_KEY, PREFS_KEY, AVATAR_KEY]);

/** مدت قفل پس از چند بار رمز اشتباه: از بار سوم به بعد افزایشی. */
export function lockoutSeconds(failed: number): number {
  if (failed < 3) return 0;
  if (failed < 5) return 30;
  if (failed < 7) return 120;
  return 600;
}
