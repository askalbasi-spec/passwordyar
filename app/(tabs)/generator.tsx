import { useCallback, useEffect, useState } from "react";
import { Switch, ToastAndroid, View } from "react-native";

import { Button, Card, Screen, StrengthBar } from "@/components/ui";
import { Text } from "@/components/text";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { DEFAULT_GENERATOR, MAX_LENGTH, MIN_LENGTH, generatePassword, type GeneratorOptions } from "@/lib/vault/generator";

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingVertical: 8 }}>
      <Text style={{ color: colors.text, fontSize: 15 }}>{label}</Text>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: colors.tealDark, false: colors.border }} thumbColor={value ? colors.teal : colors.muted} />
    </View>
  );
}

export default function GeneratorScreen() {
  const { copySecret, prefs } = useSession();
  const [options, setOptions] = useState<GeneratorOptions>(DEFAULT_GENERATOR);
  const [password, setPassword] = useState("");
  const make = useCallback((o: GeneratorOptions) => { try { setPassword(generatePassword(o)); } catch { /* حداقل یک گزینه */ } }, []);
  useEffect(() => make(options), [options, make]);
  const set = (patch: Partial<GeneratorOptions>) => {
    const next = { ...options, ...patch };
    if (!next.lower && !next.upper && !next.digits && !next.symbols) return;
    setOptions(next);
  };
  return (
    <Screen title="مولد رمز قوی">
      <Card>
        <Text selectable style={{ color: colors.teal, fontSize: 22, textAlign: "center", writingDirection: "ltr", paddingVertical: 12 }}>{password}</Text>
        <StrengthBar password={password} />
        <View style={{ flexDirection: "row-reverse", gap: 10 }}>
          <Button style={{ flex: 1 }} icon="copy-outline" label="کپی" onPress={() => { void copySecret(password).then(() => ToastAndroid.show(prefs.clipboardSeconds > 0 ? `کپی شد؛ پس از ${prefs.clipboardSeconds} ثانیه پاک می‌شود` : "کپی شد", ToastAndroid.SHORT)); }} />
          <Button style={{ flex: 1 }} kind="ghost" icon="refresh" label="رمز تازه" onPress={() => make(options)} />
        </View>
      </Card>
      <Card>
        <Text style={{ color: colors.text, textAlign: "right", marginBottom: 4 }}>طول رمز: {options.length}</Text>
        <View style={{ flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 16, marginBottom: 8 }}>
          <Button kind="ghost" label="+" onPress={() => set({ length: Math.min(MAX_LENGTH, options.length + 1) })} style={{ minWidth: 56 }} />
          <Text style={{ color: colors.teal, fontSize: 22, fontWeight: "700", minWidth: 40, textAlign: "center" }}>{options.length}</Text>
          <Button kind="ghost" label="−" onPress={() => set({ length: Math.max(MIN_LENGTH, options.length - 1) })} style={{ minWidth: 56 }} />
        </View>
        <Toggle label="حروف کوچک (a-z)" value={options.lower} onChange={(v) => set({ lower: v })} />
        <Toggle label="حروف بزرگ (A-Z)" value={options.upper} onChange={(v) => set({ upper: v })} />
        <Toggle label="ارقام (0-9)" value={options.digits} onChange={(v) => set({ digits: v })} />
        <Toggle label="نمادها (!@#…)" value={options.symbols} onChange={(v) => set({ symbols: v })} />
        <Toggle label="حذف نویسه‌های شبیه هم (O 0 l 1)" value={options.avoidAmbiguous} onChange={(v) => set({ avoidAmbiguous: v })} />
      </Card>
    </Screen>
  );
}
