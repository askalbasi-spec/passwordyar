import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { MIN_MASTER_LENGTH } from "@/lib/vault/crypto";
import { Button, Field, Notice, StrengthBar } from "./ui";
import { Text } from "./text";
import { ScrollView } from "react-native";

function Shell({ children }: { children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView keyboardShouldPersistTaps="handled" style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 40, paddingBottom: 60 }}>
      <View style={{ alignItems: "center", marginBottom: 24 }}>
        <View style={{ width: 84, height: 84, borderRadius: 26, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="lock-closed" size={42} color={colors.teal} />
        </View>
        <Text style={{ color: colors.text, fontSize: 26, fontWeight: "700", marginTop: 12 }}>پسوردیار</Text>
      </View>
      {children}
    </ScrollView>
  );
}

export function SetupScreen() {
  const { setup } = useSession();
  const [pw, setPw] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const ready = pw.length >= MIN_MASTER_LENGTH && pw === again && !busy;
  const submit = async () => {
    setBusy(true);
    setError("");
    try { await setup(pw); } catch (e) { setError(e instanceof Error ? e.message : "خطا"); setBusy(false); }
  };
  return (
    <Shell>
      <Text style={{ color: colors.muted, textAlign: "right", lineHeight: 24, marginBottom: 16 }}>یک «رمز اصلی» انتخاب کنید. همهٔ اطلاعات شما با آن رمزنگاری می‌شود و فقط روی همین گوشی می‌ماند.</Text>
      <Notice text={"مهم: رمز اصلی هیچ‌جا ذخیره نمی‌شود و قابل بازیابی نیست. اگر فراموشش کنید، اطلاعات برای همیشه از دست می‌رود. آن را جای امنی یادداشت کنید."} />
      <Field label="رمز اصلی (حداقل ۸ نویسه)" secret value={pw} onChangeText={setPw} textContentType="newPassword" />
      <StrengthBar password={pw} />
      <Field label="تکرار رمز اصلی" secret value={again} onChangeText={setAgain} />
      {again && pw !== again ? <Text style={{ color: colors.danger, textAlign: "right", marginBottom: 8 }}>دو رمز یکسان نیست.</Text> : null}
      {error ? <Text style={{ color: colors.danger, textAlign: "right", marginBottom: 8 }}>{error}</Text> : null}
      <Button label={busy ? "در حال ساخت گاوصندوق…" : "ساخت گاوصندوق"} disabled={!ready} onPress={submit} />
    </Shell>
  );
}

export function UnlockScreen() {
  const { unlock, unlockBiometric, prefs, lockedForSeconds } = useSession();
  const [pw, setPw] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const tried = useRef(false);

  useEffect(() => {
    if (prefs.biometric && !tried.current) {
      tried.current = true;
      void unlockBiometric().catch(() => undefined);
    }
  }, [prefs.biometric, unlockBiometric]);

  const submit = async () => {
    setBusy(true);
    setError("");
    try {
      const ok = await unlock(pw);
      if (!ok) setError("رمز اصلی نادرست است.");
      else setPw("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "خطا");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Shell>
      <Text style={{ color: colors.muted, textAlign: "center", marginBottom: 16 }}>برای باز کردن گاوصندوق، رمز اصلی را وارد کنید.</Text>
      <Field label="رمز اصلی" secret value={pw} onChangeText={setPw} onSubmitEditing={submit} returnKeyType="done" />
      {error ? <Text style={{ color: colors.danger, textAlign: "right", marginBottom: 8 }}>{error}</Text> : null}
      {lockedForSeconds > 0 ? <Notice tone="error" text={`به دلیل چند بار رمز اشتباه، ${lockedForSeconds} ثانیه صبر کنید.`} /> : null}
      <Button label={busy ? "در حال بازکردن…" : "باز کردن"} disabled={!pw || busy || lockedForSeconds > 0} onPress={submit} />
      {prefs.biometric ? <Button style={{ marginTop: 12 }} kind="ghost" icon="finger-print" label="اثر انگشت / قفل گوشی" disabled={lockedForSeconds > 0} onPress={() => void unlockBiometric()} /> : null}
    </Shell>
  );
}
