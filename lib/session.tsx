import * as Clipboard from "expo-clipboard";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import * as Sharing from "expo-sharing";
import { Directory, File, Paths } from "expo-file-system";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import {
  MIN_MASTER_LENGTH, VaultError, base64ToBytes, bytesToBase64, decryptWithKey, deriveKey, encryptWithKey, headerOf, newKdfHeader,
  openEnvelope, parseEnvelope, type KdfHeader,
} from "./vault/crypto";
import { emptyVault, migrateVault, type VaultData } from "./vault/types";
import { mergeVaults } from "./vault/vault";
import { DEFAULT_PREFS, clearAll, loadPrefs, loadVaultText, lockoutSeconds, saveVaultText, savePrefs, type Prefs } from "./storage";

export type SessionState = "loading" | "setup" | "locked" | "unlocked";
const BIO_KEY = "pyar.bio.key";

interface Session {
  state: SessionState;
  vault: VaultData;
  prefs: Prefs;
  biometricAvailable: boolean;
  lockedForSeconds: number;
  setup(password: string): Promise<void>;
  unlock(password: string): Promise<boolean>;
  unlockBiometric(): Promise<boolean>;
  lock(): void;
  save(next: VaultData): Promise<void>;
  setPrefs(patch: Partial<Prefs>): Promise<void>;
  enableBiometric(): Promise<boolean>;
  disableBiometric(): Promise<void>;
  changePassword(oldPassword: string, newPassword: string): Promise<boolean>;
  exportBackup(): Promise<void>;
  importBackup(password: string): Promise<{ added: number; updated: number } | null>;
  wipe(): Promise<void>;
  copySecret(text: string): Promise<void>;
}

const Ctx = createContext<Session | null>(null);
export const useSession = (): Session => {
  const value = useContext(Ctx);
  if (!value) throw new Error("SessionProvider missing");
  return value;
};

const randomBytes = (n: number) => Crypto.getRandomBytes(n);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>("loading");
  const [vault, setVault] = useState<VaultData>(emptyVault());
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [now, setNow] = useState(Date.now());
  const key = useRef<Uint8Array | null>(null);
  const header = useRef<KdfHeader | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const clipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clipValue = useRef<string | null>(null);
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      const loaded = await loadPrefs();
      setPrefsState(loaded);
      const text = await loadVaultText();
      setState(text ? "locked" : "setup");
      try {
        setBiometricAvailable((await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync()));
      } catch {
        setBiometricAvailable(false);
      }
    })().catch(() => setState("setup"));
  }, []);

  // شمارندهٔ زمان قفل پس از رمز اشتباه
  useEffect(() => {
    if (prefs.lockUntil <= Date.now()) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [prefs.lockUntil]);
  const lockedForSeconds = Math.max(0, Math.ceil((prefs.lockUntil - now) / 1000));

  const clearClipboardNow = useCallback(async () => {
    if (clipTimer.current) clearTimeout(clipTimer.current);
    clipTimer.current = null;
    const value = clipValue.current;
    clipValue.current = null;
    if (!value) return;
    try {
      if ((await Clipboard.getStringAsync()) === value) await Clipboard.setStringAsync("");
    } catch {
      // ignore
    }
  }, []);

  const lock = useCallback(() => {
    key.current = null;
    setVault(emptyVault());
    setState((s) => (s === "unlocked" ? "locked" : s));
    void clearClipboardNow();
  }, [clearClipboardNow]);

  // قفل خودکار با رفتن به پس‌زمینه
  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        const at = backgroundAt.current;
        backgroundAt.current = null;
        if (at !== null && key.current && Date.now() - at >= prefsRef.current.autoLockSeconds * 1000) lock();
      } else if (backgroundAt.current === null) {
        backgroundAt.current = Date.now();
        if (prefsRef.current.autoLockSeconds === 0) lock();
      }
    });
    return () => sub.remove();
  }, [lock]);

  const persist = useCallback(async (next: VaultData) => {
    if (!key.current || !header.current) throw new Error("locked");
    const env = encryptWithKey(JSON.stringify(next), key.current, header.current, randomBytes);
    await saveVaultText(JSON.stringify(env));
  }, []);

  const updatePrefs = useCallback(async (patch: Partial<Prefs>) => {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    setPrefsState(next);
    await savePrefs(next);
  }, []);

  const finishUnlock = useCallback(async (k: Uint8Array, h: KdfHeader, data: VaultData) => {
    key.current = k;
    header.current = h;
    setVault(data);
    setState("unlocked");
    await updatePrefs({ failedAttempts: 0, lockUntil: 0 });
  }, [updatePrefs]);

  const value = useMemo<Session>(() => ({
    state, vault, prefs, biometricAvailable, lockedForSeconds,

    async setup(password) {
      if (password.length < MIN_MASTER_LENGTH) throw new VaultError("weak-password", `رمز اصلی باید حداقل ${MIN_MASTER_LENGTH} نویسه باشد.`);
      const h = newKdfHeader(randomBytes);
      const k = await deriveKey(password, h.salt, h);
      key.current = k;
      header.current = h;
      const data = emptyVault();
      await persist(data);
      setVault(data);
      setState("unlocked");
    },

    async unlock(password) {
      if (prefsRef.current.lockUntil > Date.now()) return false;
      const text = await loadVaultText();
      if (!text) return false;
      try {
        const env = parseEnvelope(text);
        const opened = await openEnvelope(env, password);
        const data = migrateVault(JSON.parse(opened.plain));
        if (!data) throw new VaultError("invalid-data", "داده‌ها خوانده نشد.");
        await finishUnlock(opened.key, headerOf(env), data);
        return true;
      } catch (error) {
        if (error instanceof VaultError && error.code === "wrong-password") {
          const failed = prefsRef.current.failedAttempts + 1;
          await updatePrefs({ failedAttempts: failed, lockUntil: Date.now() + lockoutSeconds(failed) * 1000 });
          setNow(Date.now());
          return false;
        }
        throw error;
      }
    },

    async unlockBiometric() {
      if (!prefsRef.current.biometric || prefsRef.current.lockUntil > Date.now()) return false;
      const auth = await LocalAuthentication.authenticateAsync({ promptMessage: "باز کردن پسوردیار", cancelLabel: "رمز اصلی", disableDeviceFallback: false });
      if (!auth.success) return false;
      const stored = await SecureStore.getItemAsync(BIO_KEY);
      const text = await loadVaultText();
      if (!stored || !text) return false;
      try {
        const env = parseEnvelope(text);
        const k = base64ToBytes(stored);
        const data = migrateVault(JSON.parse(decryptWithKey(env, k)));
        if (!data) return false;
        await finishUnlock(k, headerOf(env), data);
        return true;
      } catch {
        // کلید ذخیره‌شده دیگر معتبر نیست (مثلاً رمز عوض شده)
        await SecureStore.deleteItemAsync(BIO_KEY).catch(() => undefined);
        await updatePrefs({ biometric: false });
        return false;
      }
    },

    lock,

    async save(next) {
      await persist(next);
      setVault(next);
    },

    setPrefs: updatePrefs,

    async enableBiometric() {
      if (!key.current) return false;
      const auth = await LocalAuthentication.authenticateAsync({ promptMessage: "فعال‌سازی ورود با اثر انگشت یا قفل گوشی" });
      if (!auth.success) return false;
      await SecureStore.setItemAsync(BIO_KEY, bytesToBase64(key.current));
      await updatePrefs({ biometric: true });
      return true;
    },

    async disableBiometric() {
      await SecureStore.deleteItemAsync(BIO_KEY).catch(() => undefined);
      await updatePrefs({ biometric: false });
    },

    async changePassword(oldPassword, newPassword) {
      if (newPassword.length < MIN_MASTER_LENGTH) throw new VaultError("weak-password", `رمز اصلی باید حداقل ${MIN_MASTER_LENGTH} نویسه باشد.`);
      const text = await loadVaultText();
      if (!text) return false;
      try {
        await openEnvelope(parseEnvelope(text), oldPassword);
      } catch {
        return false;
      }
      const h = newKdfHeader(randomBytes);
      const k = await deriveKey(newPassword, h.salt, h);
      key.current = k;
      header.current = h;
      await persist(vault);
      if (prefsRef.current.biometric) await SecureStore.setItemAsync(BIO_KEY, bytesToBase64(k));
      return true;
    },

    async exportBackup() {
      const text = await loadVaultText();
      if (!text) return;
      const stamp = new Date().toISOString().slice(0, 10);
      const dir = new Directory(Paths.cache, "backup");
      if (!dir.exists) dir.create();
      const file = new File(dir, `passwordyar-${stamp}.pybackup`);
      if (file.exists) file.delete();
      file.create();
      file.write(text); // همان پوشش رمزنگاری‌شدهٔ گاوصندوق؛ بدون رمز اصلی خوانا نیست
      if (!(await Sharing.isAvailableAsync())) throw new Error("اشتراک‌گذاری فایل در این دستگاه ممکن نیست.");
      await Sharing.shareAsync(file.uri, { mimeType: "application/octet-stream", dialogTitle: "پشتیبان رمزنگاری‌شدهٔ پسوردیار" });
    },

    async importBackup(password) {
      const picked = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: false });
      if (picked.canceled || !picked.assets[0]) return null;
      const text = await new File(picked.assets[0].uri).text();
      const opened = await openEnvelope(parseEnvelope(text), password);
      const incoming = migrateVault(JSON.parse(opened.plain));
      if (!incoming) throw new VaultError("invalid-data", "داده‌های فایل خوانده نشد.");
      const merged = mergeVaults(vault, incoming);
      await persist(merged.vault);
      setVault(merged.vault);
      return { added: merged.added, updated: merged.updated };
    },

    async wipe() {
      key.current = null;
      header.current = null;
      await SecureStore.deleteItemAsync(BIO_KEY).catch(() => undefined);
      await clearAll();
      await clearClipboardNow();
      setVault(emptyVault());
      setPrefsState(DEFAULT_PREFS);
      setState("setup");
    },

    async copySecret(text) {
      await clearClipboardNow();
      await Clipboard.setStringAsync(text);
      clipValue.current = text;
      const seconds = prefsRef.current.clipboardSeconds;
      if (seconds > 0) clipTimer.current = setTimeout(() => void clearClipboardNow(), seconds * 1000);
    },
  }), [state, vault, prefs, biometricAvailable, lockedForSeconds, persist, finishUnlock, lock, updatePrefs, clearClipboardNow]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

