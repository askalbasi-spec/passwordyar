import * as Clipboard from "expo-clipboard";
import * as Crypto from "expo-crypto";
import * as DocumentPicker from "expo-document-picker";
import { Directory, File, Paths } from "expo-file-system";
import * as LocalAuthentication from "expo-local-authentication";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AppState } from "react-native";

import { listImageIds, loadImage, pruneExcept, readRaw, removeAllImages, removeImage, saveImage, writeRaw } from "./attachments";
import { syncReminders } from "./reminders";
import { DEFAULT_PREFS, clearAll, loadAvatar, loadPrefs, loadVaultText, lockoutSeconds, saveAvatar, savePrefs, saveVaultText, type Prefs } from "./storage";
import { makeBundle, readBundle, reencryptAttachment } from "./vault/attachments-crypto";
import {
  MIN_MASTER_LENGTH, VaultError, base64ToBytes, bytesToBase64, decryptV2, deriveKey, encodeRecoveryKey, headerOf, newDek, newKdfHeader, newRecoveryBytes,
  openEnvelope, openWithRecovery, parseEnvelope, recoveryKek, sealV2, stateOfV2, unwrapKey, upgradeV1, wrapKey, type KeyState,
} from "./vault/crypto";
import { emptyVault, migrateVault, type VaultData } from "./vault/types";
import { mergeVaults } from "./vault/vault";

export type SessionState = "loading" | "setup" | "locked" | "unlocked";
const BIO_KEY = "pyar.bio.key";

interface Session {
  state: SessionState;
  vault: VaultData;
  prefs: Prefs;
  avatar: string | null;
  biometricAvailable: boolean;
  lockedForSeconds: number;
  hasRecovery: boolean;
  /** کلید بازیابیِ تازه‌ساخته که باید فقط یک‌بار به کاربر نشان داده شود */
  recoveryToShow: string | null;
  dismissRecovery(): void;
  setup(password: string): Promise<void>;
  unlock(password: string): Promise<boolean>;
  unlockWithRecovery(recoveryKey: string, newPassword: string): Promise<boolean>;
  unlockBiometric(): Promise<boolean>;
  lock(): void;
  save(next: VaultData): Promise<void>;
  setPrefs(patch: Partial<Prefs>): Promise<void>;
  setAvatar(base64: string | null): Promise<void>;
  enableBiometric(): Promise<boolean>;
  disableBiometric(): Promise<void>;
  changePassword(oldPassword: string, newPassword: string): Promise<boolean>;
  createRecoveryKey(): Promise<void>;
  addImage(base64: string): string;
  getImage(id: string): Promise<string | null>;
  discardImages(ids: string[]): void;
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
const referencedImages = (v: VaultData) => new Set(v.items.flatMap((i) => i.images ?? []));

export function SessionProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SessionState>("loading");
  const [vault, setVault] = useState<VaultData>(emptyVault());
  const [prefs, setPrefsState] = useState<Prefs>(DEFAULT_PREFS);
  const [avatar, setAvatarState] = useState<string | null>(null);
  const [biometricAvailable, setBiometricAvailable] = useState(false);
  const [hasRecovery, setHasRecovery] = useState(false);
  const [recoveryToShow, setRecoveryToShow] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now());
  const keys = useRef<KeyState | null>(null);
  const prefsRef = useRef(prefs);
  prefsRef.current = prefs;
  const clipTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clipValue = useRef<string | null>(null);
  const backgroundAt = useRef<number | null>(null);

  useEffect(() => {
    (async () => {
      setPrefsState(await loadPrefs());
      setAvatarState(await loadAvatar());
      const text = await loadVaultText();
      setState(text ? "locked" : "setup");
      try {
        setBiometricAvailable((await LocalAuthentication.hasHardwareAsync()) && (await LocalAuthentication.isEnrolledAsync()));
      } catch {
        setBiometricAvailable(false);
      }
    })().catch(() => setState("setup"));
  }, []);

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
    keys.current = null;
    setVault(emptyVault());
    setRecoveryToShow(null);
    setState((s) => (s === "unlocked" ? "locked" : s));
    void clearClipboardNow();
  }, [clearClipboardNow]);

  useEffect(() => {
    const sub = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        const at = backgroundAt.current;
        backgroundAt.current = null;
        if (at !== null && keys.current && Date.now() - at >= prefsRef.current.autoLockSeconds * 1000) lock();
      } else if (backgroundAt.current === null) {
        backgroundAt.current = Date.now();
        if (prefsRef.current.autoLockSeconds === 0) lock();
      }
    });
    return () => sub.remove();
  }, [lock]);

  // یادآوری تاریخ‌ها: بعد از هر تغییر خزانه دوباره برنامه‌ریزی می‌شود.
  useEffect(() => {
    if (state === "unlocked") void syncReminders(vault.items, vault.customCategories, prefs.reminders);
  }, [state, vault, prefs.reminders]);

  const persistWith = useCallback(async (data: VaultData, k: KeyState) => {
    await saveVaultText(JSON.stringify(sealV2(JSON.stringify(data), k, randomBytes)));
  }, []);

  const persist = useCallback(async (data: VaultData) => {
    if (!keys.current) throw new Error("locked");
    await persistWith(data, keys.current);
  }, [persistWith]);

  const updatePrefs = useCallback(async (patch: Partial<Prefs>) => {
    const next = { ...prefsRef.current, ...patch };
    prefsRef.current = next;
    setPrefsState(next);
    await savePrefs(next);
  }, []);

  const finishUnlock = useCallback(async (k: KeyState, data: VaultData, upgradedText?: string) => {
    keys.current = k;
    if (upgradedText) {
      await saveVaultText(upgradedText);
      if (prefsRef.current.biometric) await SecureStore.setItemAsync(BIO_KEY, bytesToBase64(k.dek)).catch(() => undefined);
    }
    setHasRecovery(!!k.recovery);
    setVault(data);
    setState("unlocked");
    try { pruneExcept(referencedImages(data)); } catch { /* پاکسازی اختیاری است */ }
    await updatePrefs({ failedAttempts: 0, lockUntil: 0 });
  }, [updatePrefs]);

  const registerFailure = useCallback(async () => {
    const failed = prefsRef.current.failedAttempts + 1;
    await updatePrefs({ failedAttempts: failed, lockUntil: Date.now() + lockoutSeconds(failed) * 1000 });
    setNow(Date.now());
  }, [updatePrefs]);

  const newKeyState = useCallback(async (password: string, dek: Uint8Array, recovery?: KeyState["recovery"]): Promise<KeyState> => {
    const header = newKdfHeader(randomBytes);
    const kek = await deriveKey(password, header.salt, header);
    return { dek, header, wrap: wrapKey(kek, dek, randomBytes), recovery };
  }, []);

  const parseData = (plain: string): VaultData => {
    const data = migrateVault(JSON.parse(plain));
    if (!data) throw new VaultError("invalid-data", "داده‌ها خوانده نشد.");
    return data;
  };

  const value = useMemo<Session>(() => ({
    state, vault, prefs, avatar, biometricAvailable, lockedForSeconds, hasRecovery, recoveryToShow,
    dismissRecovery: () => setRecoveryToShow(null),

    async setup(password) {
      if (password.length < MIN_MASTER_LENGTH) throw new VaultError("weak-password", `رمز اصلی باید حداقل ${MIN_MASTER_LENGTH} نویسه باشد.`);
      const dek = newDek(randomBytes);
      const rec = newRecoveryBytes(randomBytes);
      const k = await newKeyState(password, dek, wrapKey(recoveryKek(rec), dek, randomBytes));
      const data = emptyVault();
      await persistWith(data, k);
      keys.current = k;
      setHasRecovery(true);
      setVault(data);
      setRecoveryToShow(encodeRecoveryKey(rec));
      setState("unlocked");
    },

    async unlock(password) {
      if (prefsRef.current.lockUntil > Date.now()) return false;
      const text = await loadVaultText();
      if (!text) return false;
      try {
        const opened = await openEnvelope(parseEnvelope(text), password, randomBytes);
        await finishUnlock(opened.state, parseData(opened.plain), opened.upgraded ? JSON.stringify(opened.upgraded) : undefined);
        return true;
      } catch (error) {
        if (error instanceof VaultError && error.code === "wrong-password") { await registerFailure(); return false; }
        throw error;
      }
    },

    async unlockWithRecovery(recoveryKey, newPassword) {
      if (prefsRef.current.lockUntil > Date.now()) return false;
      if (newPassword.length < MIN_MASTER_LENGTH) throw new VaultError("weak-password", `رمز اصلی جدید باید حداقل ${MIN_MASTER_LENGTH} نویسه باشد.`);
      const text = await loadVaultText();
      if (!text) return false;
      try {
        const opened = openWithRecovery(parseEnvelope(text), recoveryKey);
        const k = await newKeyState(newPassword, opened.state.dek, opened.state.recovery);
        const data = parseData(opened.plain);
        await persistWith(data, k);
        if (prefsRef.current.biometric) await SecureStore.setItemAsync(BIO_KEY, bytesToBase64(k.dek)).catch(() => undefined);
        await finishUnlock(k, data);
        return true;
      } catch (error) {
        if (error instanceof VaultError && error.code === "wrong-password") { await registerFailure(); return false; }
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
        if (env.version === 1) {
          const up = upgradeV1(env, k, randomBytes);
          await finishUnlock(up.state, parseData(up.plain), JSON.stringify(up.env));
        } else {
          await finishUnlock(stateOfV2(env, k), parseData(decryptV2(env, k)));
        }
        return true;
      } catch {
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

    async setAvatar(base64) {
      await saveAvatar(base64);
      setAvatarState(base64);
    },

    async enableBiometric() {
      if (!keys.current) return false;
      const auth = await LocalAuthentication.authenticateAsync({ promptMessage: "فعال‌سازی ورود با اثر انگشت یا قفل گوشی" });
      if (!auth.success) return false;
      await SecureStore.setItemAsync(BIO_KEY, bytesToBase64(keys.current.dek));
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
      if (!text || !keys.current) return false;
      try {
        const env = parseEnvelope(text);
        unwrapKey(await deriveKey(oldPassword, base64ToBytes(env.salt), env), (env as { wrap: { nonce: string; data: string } }).wrap);
      } catch {
        return false;
      }
      // فقط بستهٔ کلید عوض می‌شود؛ کلید داده، تصاویر و کلید بازیابی همان می‌مانند.
      const k = await newKeyState(newPassword, keys.current.dek, keys.current.recovery);
      await persistWith(vault, k);
      keys.current = k;
      return true;
    },

    async createRecoveryKey() {
      if (!keys.current) return;
      const rec = newRecoveryBytes(randomBytes);
      const k: KeyState = { ...keys.current, recovery: wrapKey(recoveryKek(rec), keys.current.dek, randomBytes) };
      await persistWith(vault, k);
      keys.current = k;
      setHasRecovery(true);
      setRecoveryToShow(encodeRecoveryKey(rec));
    },

    addImage(base64) {
      if (!keys.current) throw new Error("locked");
      return saveImage(base64, keys.current.dek);
    },

    async getImage(id) {
      if (!keys.current) return null;
      try { return await loadImage(id, keys.current.dek); } catch { return null; }
    },

    discardImages(ids) {
      for (const id of ids) removeImage(id);
    },

    async exportBackup() {
      const text = await loadVaultText();
      if (!text) return;
      const attachments: Record<string, string> = {};
      for (const id of referencedImages(vault)) {
        const raw = await readRaw(id);
        if (raw) attachments[id] = raw;
      }
      const stamp = new Date().toISOString().slice(0, 10);
      const dir = new Directory(Paths.cache, "backup");
      if (!dir.exists) dir.create();
      const file = new File(dir, `passwordyar-${stamp}.pybackup`);
      if (file.exists) file.delete();
      file.create();
      file.write(makeBundle(text, attachments)); // خزانه و تصاویر هر دو رمزنگاری‌شده‌اند
      if (!(await Sharing.isAvailableAsync())) throw new Error("اشتراک‌گذاری فایل در این دستگاه ممکن نیست.");
      await Sharing.shareAsync(file.uri, { mimeType: "application/octet-stream", dialogTitle: "پشتیبان رمزنگاری‌شدهٔ پسوردیار" });
    },

    async importBackup(password) {
      if (!keys.current) return null;
      const picked = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true, multiple: false });
      if (picked.canceled || !picked.assets[0]) return null;
      const bundle = readBundle(await new File(picked.assets[0].uri).text());
      const opened = await openEnvelope(parseEnvelope(bundle.envelopeText), password, randomBytes);
      const incoming = parseData(opened.plain);
      const merged = mergeVaults(vault, incoming);
      // تصاویر با کلید پشتیبان رمز شده‌اند؛ با کلید همین خزانه دوباره رمز می‌شوند.
      const have = new Set(listImageIds());
      for (const id of referencedImages(incoming)) {
        const raw = bundle.attachments[id];
        if (raw && !have.has(id)) writeRaw(id, reencryptAttachment(raw, opened.state.dek, keys.current.dek, id, randomBytes));
      }
      await persist(merged.vault);
      setVault(merged.vault);
      return { added: merged.added, updated: merged.updated };
    },

    async wipe() {
      keys.current = null;
      await SecureStore.deleteItemAsync(BIO_KEY).catch(() => undefined);
      try { removeAllImages(); } catch { /* ignore */ }
      await clearAll();
      await clearClipboardNow();
      await syncReminders([], [], false);
      setVault(emptyVault());
      setPrefsState(DEFAULT_PREFS);
      setAvatarState(null);
      setHasRecovery(false);
      setRecoveryToShow(null);
      setState("setup");
    },

    async copySecret(text) {
      await clearClipboardNow();
      await Clipboard.setStringAsync(text);
      clipValue.current = text;
      const seconds = prefsRef.current.clipboardSeconds;
      if (seconds > 0) clipTimer.current = setTimeout(() => void clearClipboardNow(), seconds * 1000);
    },
  }), [state, vault, prefs, avatar, biometricAvailable, lockedForSeconds, hasRecovery, recoveryToShow, persist, persistWith, finishUnlock, registerFailure, newKeyState, lock, updatePrefs, clearClipboardNow]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
