import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, Pressable, ToastAndroid, View } from "react-native";

import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { DEFAULT_GENERATOR, generatePassword } from "@/lib/vault/generator";
import { findCategory, type CustomCategory, type FieldDef } from "@/lib/vault/schema";
import type { ItemInput, VaultItem } from "@/lib/vault/types";
import { formatCard, subtitleOf } from "@/lib/vault/vault";
import { Button, Field, IconButton, Notice, Sheet, StrengthBar } from "./ui";
import { Text } from "./text";

const toast = (m: string) => ToastAndroid.show(m, ToastAndroid.SHORT);

export const blankItem = (category: string): ItemInput => ({ category, title: "", favorite: false, fields: {} });

function keyboardFor(f: FieldDef) {
  if (f.kind === "phone" || f.kind === "card") return "number-pad" as const;
  if (f.kind === "url") return "url" as const;
  return "default" as const;
}

export function ItemEditor({ visible, initial, custom, onClose, onSave }: { visible: boolean; initial: ItemInput | null; custom: CustomCategory[]; onClose: () => void; onSave: (item: ItemInput) => void }) {
  const [item, setItem] = useState<ItemInput | null>(initial);
  useEffect(() => setItem(initial), [initial, visible]);
  if (!item) return null;
  const cat = findCategory(item.category, custom);
  const setField = (key: string, value: string) => setItem({ ...item, fields: { ...item.fields, [key]: value } });
  const valid = item.title.trim().length > 0;
  return (
    <Sheet visible={visible} onClose={onClose} title={cat.label}>
      {cat.warn ? <Notice text={cat.warn} /> : null}
      <Field label="عنوان" value={item.title} onChangeText={(v) => setItem({ ...item, title: v })} />
      {cat.fields.map((f) => {
        const value = item.fields[f.key] ?? "";
        const common = { key: f.key, label: f.label, value } as const;
        if (f.kind === "secret") {
          return (
            <View key={f.key}>
              {f.warn ? <Notice text={f.warn} /> : null}
              <Field {...common} secret
                right={f.password ? <IconButton icon="sparkles" label="ساخت رمز قوی" color={colors.gold} onPress={() => setField(f.key, generatePassword(DEFAULT_GENERATOR))} /> : undefined}
                onChangeText={(v) => setField(f.key, v)} />
              {f.password ? <StrengthBar password={value} /> : null}
            </View>
          );
        }
        if (f.kind === "multiline") return <Field {...common} multiline onChangeText={(v) => setField(f.key, v)} />;
        if (f.kind === "card") return <Field {...common} keyboardType="number-pad" onChangeText={(v) => setField(f.key, v.replace(/\D/g, "").slice(0, 19))} />;
        return <Field {...common} keyboardType={keyboardFor(f)} placeholder={f.kind === "date" ? "مثلاً ۱۴۰۵/۰۳/۱۰" : undefined} onChangeText={(v) => setField(f.key, v)} />;
      })}
      <Button label="ذخیره" disabled={!valid} onPress={() => onSave({ ...item, title: item.title.trim(), fields: Object.fromEntries(Object.entries(item.fields).filter(([, v]) => v.trim() !== "")) })} />
    </Sheet>
  );
}

function Row({ label, value, secret, copy }: { label: string; value?: string; secret?: boolean; copy?: boolean }) {
  const { copySecret, prefs } = useSession();
  const [shown, setShown] = useState(false);
  if (!value) return null;
  const display = secret && !shown ? "••••••••" : value;
  return (
    <View style={{ borderBottomWidth: 1, borderBottomColor: colors.border, paddingVertical: 10 }}>
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right" }}>{label}</Text>
      <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 4 }}>
        <Text selectable={!secret} style={{ color: colors.text, fontSize: 16, flex: 1, textAlign: "right" }}>{display}</Text>
        {secret ? <IconButton icon={shown ? "eye-off-outline" : "eye-outline"} label={shown ? "پنهان کردن" : "نمایش"} onPress={() => setShown((v) => !v)} /> : null}
        {copy ? <IconButton icon="copy-outline" label={`کپی ${label}`} color={colors.teal} onPress={() => { void copySecret(value).then(() => toast(secret && prefs.clipboardSeconds > 0 ? `کپی شد؛ پس از ${prefs.clipboardSeconds} ثانیه پاک می‌شود` : "کپی شد")); }} /> : null}
      </View>
    </View>
  );
}

export function ItemDetail({ item, custom, onClose, onEdit, onDelete, onFavorite }: { item: VaultItem | null; custom: CustomCategory[]; onClose: () => void; onEdit: () => void; onDelete: () => void; onFavorite: () => void }) {
  if (!item) return null;
  const cat = findCategory(item.category, custom);
  const confirmDelete = () => Alert.alert("حذف", `«${item.title}» برای همیشه حذف شود؟`, [{ text: "انصراف", style: "cancel" }, { text: "حذف", style: "destructive", onPress: onDelete }]);
  return (
    <Sheet visible onClose={onClose} title={item.title}>
      <Text style={{ color: colors.muted, textAlign: "right", marginBottom: 4 }}>{cat.label}</Text>
      {cat.fields.map((f) => {
        const v = item.fields[f.key];
        if (!v) return null;
        return <Row key={f.key} label={f.label} value={f.kind === "card" ? formatCard(v) : v} secret={f.kind === "secret"} copy />;
      })}
      <View style={{ flexDirection: "row-reverse", gap: 10, marginTop: 16 }}>
        <Button style={{ flex: 1 }} kind="ghost" icon="create-outline" label="ویرایش" onPress={onEdit} />
        <Button style={{ flex: 1 }} kind="ghost" icon={item.favorite ? "star" : "star-outline"} label={item.favorite ? "حذف از برگزیده" : "برگزیده"} onPress={onFavorite} />
      </View>
      <Button style={{ marginTop: 10 }} kind="danger" icon="trash-outline" label="حذف" onPress={confirmDelete} />
    </Sheet>
  );
}

export function ItemRow({ item, custom, onPress }: { item: VaultItem; custom: CustomCategory[]; onPress: () => void }) {
  const cat = findCategory(item.category, custom);
  const sub = subtitleOf(item, custom);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row-reverse", alignItems: "center", gap: 12, backgroundColor: pressed ? colors.cardAlt : colors.card, borderRadius: 14, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border })}>
      <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: colors.cardAlt, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={cat.icon} size={22} color={colors.teal} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 16, fontWeight: "600", textAlign: "right" }}>{item.title}</Text>
        <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13, textAlign: "right" }}>{cat.label}{sub ? ` · ${sub}` : ""}</Text>
      </View>
      {item.favorite ? <Ionicons name="star" size={18} color={colors.gold} /> : null}
    </Pressable>
  );
}
