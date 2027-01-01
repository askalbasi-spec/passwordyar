import Constants from "expo-constants";
import { useState } from "react";
import { Alert, ToastAndroid, View } from "react-native";

import { Button, Card, Chip, Field, Notice, Screen, Sheet, StrengthBar } from "@/components/ui";
import { Text } from "@/components/text";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { MIN_MASTER_LENGTH, VaultError } from "@/lib/vault/crypto";

const LOCK_OPTIONS: [string, number][] = [["بلافاصله", 0], ["۳۰ ثانیه", 30], ["۱ دقیقه", 60], ["۵ دقیقه", 300]];
const CLIP_OPTIONS: [string, number][] = [["۱۰ ثانیه", 10], ["۳۰ ثانیه", 30], ["۶۰ ثانیه", 60], ["پاک نشود", 0]];
const toast = (m: string) => ToastAndroid.show(m, ToastAndroid.LONG);
const message = (e: unknown) => (e instanceof VaultError ? e.message : e instanceof Error ? e.message : "خطای ناشناخته");

export default function SettingsScreen() {
  const s = useSession();
  const [sheet, setSheet] = useState<null | "password" | "import">(null);
  const [oldPw, setOldPw] = useState("");
  const [newPw, setNewPw] = useState("");
  const [importPw, setImportPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const close = () => { setSheet(null); setOldPw(""); setNewPw(""); setImportPw(""); setError(""); setBusy(false); };

  const guard = async (fn: () => Promise<void>) => { setBusy(true); setError(""); try { await fn(); } catch (e) { setError(message(e)); } finally { setBusy(false); } };

  return (
    <Screen title="تنظیمات">
      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginBottom: 8 }}>قفل خودکار</Text>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 }}>
          {LOCK_OPTIONS.map(([l, v]) => <Chip key={v} label={l} active={s.prefs.autoLockSeconds === v} onPress={() => void s.setPrefs({ autoLockSeconds: v })} />)}
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginTop: 6 }}>مدتی که برنامه در پس‌زمینه باشد تا دوباره قفل شود.</Text>
      </Card>

      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginBottom: 8 }}>پاک‌شدن خودکار کلیپ‌بورد</Text>
        <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8 }}>
          {CLIP_OPTIONS.map(([l, v]) => <Chip key={v} label={l} active={s.prefs.clipboardSeconds === v} onPress={() => void s.setPrefs({ clipboardSeconds: v })} />)}
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginTop: 6 }}>پاک‌شدن فقط تا زمانی کار می‌کند که برنامه در حافظه باز بماند؛ با قفل‌شدن هم پاک می‌شود.</Text>
      </Card>

      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginBottom: 8 }}>یادآوری تاریخ‌ها با اعلان</Text>
        <View style={{ flexDirection: "row-reverse", gap: 8 }}>
          <Chip label="روشن" active={s.prefs.reminders} onPress={() => void s.setPrefs({ reminders: true })} />
          <Chip label="خاموش" active={!s.prefs.reminders} onPress={() => void s.setPrefs({ reminders: false })} />
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginTop: 6, lineHeight: 20 }}>۳۰ روز، ۷ روز و روز موعدِ تاریخ‌های انقضا و تمدید (کارت، مدارک، لایسنس، سرور…) اعلان می‌آید. متن اعلان هیچ اطلاعاتی از خزانه ندارد.</Text>
      </Card>

      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginBottom: 6 }}>کلید بازیابی</Text>
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginBottom: 8, lineHeight: 20 }}>{s.hasRecovery ? "کلید بازیابی ساخته شده است. اگر گمش کرده‌اید یا لو رفته، کلید تازه بسازید (کلید قبلی از کار می‌افتد)." : "هنوز کلید بازیابی ندارید؛ اگر رمز اصلی را فراموش کنید اطلاعات برنمی‌گردد."}</Text>
        <Button kind="ghost" icon="key" label={s.hasRecovery ? "ساخت کلید بازیابی تازه" : "ساخت کلید بازیابی"} onPress={() => void s.createRecoveryKey()} />
      </Card>

      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginBottom: 6 }}>ورود با اثر انگشت / قفل گوشی</Text>
        {s.biometricAvailable ? (
          s.prefs.biometric ? (
            <Button kind="ghost" label="غیرفعال کردن" onPress={() => void s.disableBiometric()} />
          ) : (
            <>
              <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginBottom: 8, lineHeight: 20 }}>با فعال‌سازی، کلید گاوصندوق در حافظهٔ امن اندروید نگه‌داری می‌شود و با اثر انگشت یا قفل گوشی باز می‌شود. این روش راحت‌تر است ولی از «فقط رمز اصلی» کمی کم‌امن‌تر.</Text>
              <Button label="فعال‌سازی" icon="finger-print" onPress={() => void s.enableBiometric().then((ok) => toast(ok ? "فعال شد" : "تأیید نشد"))} />
            </>
          )
        ) : <Text style={{ color: colors.muted, textAlign: "right" }}>روی این گوشی اثر انگشت یا قفل صفحه تنظیم نشده است.</Text>}
      </Card>

      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginBottom: 8 }}>رمز اصلی و پشتیبان</Text>
        <Button style={{ marginBottom: 8 }} kind="ghost" icon="key-outline" label="تغییر رمز اصلی" onPress={() => setSheet("password")} />
        <Button style={{ marginBottom: 8 }} kind="ghost" icon="share-outline" label="گرفتن پشتیبان رمزنگاری‌شده" onPress={() => void s.exportBackup().catch((e) => toast(message(e)))} />
        <Button kind="ghost" icon="download-outline" label="بازیابی از پشتیبان" onPress={() => setSheet("import")} />
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginTop: 8, lineHeight: 20 }}>فایل پشتیبان شامل اطلاعات و تصاویر (هر دو رمزنگاری‌شده) است و با رمز اصلیِ زمان ساخت باز می‌شود. آن را جایی امن (فضای ابری یا حافظهٔ دیگر) نگه دارید.</Text>
      </Card>

      <Card>
        <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginBottom: 8 }}>اسکرین‌شات</Text>
        <View style={{ flexDirection: "row-reverse", gap: 8 }}>
          <Chip label="ممنوع (امن‌تر)" active={!s.prefs.allowScreenshots} onPress={() => void s.setPrefs({ allowScreenshots: false })} />
          <Chip label="مجاز" active={s.prefs.allowScreenshots} onPress={() => void s.setPrefs({ allowScreenshots: true })} />
        </View>
        <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginTop: 6, lineHeight: 20 }}>به‌طور پیش‌فرض عکس‌گرفتن از صفحه ممنوع است. برای گرفتن تصویر معرفی برنامه موقتاً «مجاز» کنید و بعد حتماً به «ممنوع» برگردانید.</Text>
      </Card>

      <Card>
        <Button kind="ghost" icon="lock-closed" label="قفل کردن اکنون" onPress={s.lock} />
        <View style={{ height: 8 }} />
        <Button kind="danger" icon="trash-outline" label="پاک کردن کامل گاوصندوق"
          onPress={() => Alert.alert("پاک کردن کامل", "همهٔ رمزها و کارت‌ها برای همیشه حذف می‌شود و برنگشتنی است. مطمئنید؟", [{ text: "انصراف", style: "cancel" }, { text: "پاک شود", style: "destructive", onPress: () => void s.wipe() }])} />
      </Card>

      <Text style={{ color: colors.muted, textAlign: "center", fontSize: 12, lineHeight: 20 }}>
        پسوردیار · نسخه {Constants.expoConfig?.version ?? "1.0.0"} (ساخت {String(Constants.expoConfig?.android?.versionCode ?? "-")}){"\n"}
        همهٔ اطلاعات فقط روی همین گوشی و رمزنگاری‌شده است؛ هیچ داده‌ای به اینترنت فرستاده نمی‌شود.
      </Text>

      <Sheet visible={sheet === "password"} onClose={close} title="تغییر رمز اصلی">
        <Field label="رمز اصلی فعلی" secret value={oldPw} onChangeText={setOldPw} />
        <Field label={`رمز اصلی جدید (حداقل ${MIN_MASTER_LENGTH} نویسه)`} secret value={newPw} onChangeText={setNewPw} />
        <StrengthBar password={newPw} />
        {error ? <Notice tone="error" text={error} /> : null}
        <Button label={busy ? "در حال انجام…" : "تغییر رمز"} disabled={busy || !oldPw || newPw.length < MIN_MASTER_LENGTH}
          onPress={() => void guard(async () => { const ok = await s.changePassword(oldPw, newPw); if (!ok) setError("رمز فعلی نادرست است."); else { close(); toast("رمز اصلی تغییر کرد"); } })} />
      </Sheet>

      <Sheet visible={sheet === "import"} onClose={close} title="بازیابی از پشتیبان">
        <Notice tone="info" text="رمز اصلیِ زمانِ ساخت فایل پشتیبان را وارد کنید، سپس فایل را انتخاب کنید. موارد جدید به گاوصندوق فعلی اضافه می‌شود و چیزی حذف نمی‌شود." />
        <Field label="رمز اصلیِ فایل پشتیبان" secret value={importPw} onChangeText={setImportPw} />
        {error ? <Notice tone="error" text={error} /> : null}
        <Button label={busy ? "در حال انجام…" : "انتخاب فایل"} disabled={busy || !importPw}
          onPress={() => void guard(async () => { const r = await s.importBackup(importPw); if (r) { close(); toast(`${r.added} مورد اضافه و ${r.updated} مورد به‌روز شد`); } })} />
      </Sheet>
    </Screen>
  );
}
