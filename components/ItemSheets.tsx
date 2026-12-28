import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, Pressable, ToastAndroid, View } from "react-native";

import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { DEFAULT_GENERATOR, generatePassword } from "@/lib/vault/generator";
import { CATEGORIES, ITEM_TYPE_LABEL, type ItemInput, type ItemType, type VaultItem } from "@/lib/vault/types";
import { formatCard, maskNumber } from "@/lib/vault/vault";
import { Button, Chip, Field, IconButton, Sheet, StrengthBar } from "./ui";
import { Text } from "./text";

const toast = (m: string) => ToastAndroid.show(m, ToastAndroid.SHORT);

export const blankItem = (type: ItemType): ItemInput => ({ type, title: "", category: type === "card" ? "بانک" : "عمومی", favorite: false });

export function ItemEditor({ visible, initial, onClose, onSave }: { visible: boolean; initial: ItemInput | null; onClose: () => void; onSave: (item: ItemInput) => void }) {
  const [item, setItem] = useState<ItemInput | null>(initial);
  useEffect(() => setItem(initial), [initial, visible]);
  if (!item) return null;
  const set = <K extends keyof ItemInput>(key: K, value: ItemInput[K]) => setItem({ ...item, [key]: value });
  const valid = item.title.trim().length > 0;
  return (
    <Sheet visible={visible} onClose={onClose} title={ITEM_TYPE_LABEL[item.type]}>
      <Field label="عنوان" value={item.title} onChangeText={(v) => set("title", v)} />
      <Text style={{ color: colors.muted, fontSize: 13, textAlign: "right", marginBottom: 6 }}>دسته</Text>
      <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 8, marginBottom: 12 }}>
        {CATEGORIES.map((c) => <Chip key={c} label={c} active={item.category === c} onPress={() => set("category", c)} />)}
      </View>
      {item.type === "login" ? (
        <>
          <Field label="نام کاربری / ایمیل" value={item.username ?? ""} onChangeText={(v) => set("username", v)} keyboardType="email-address" />
          <Field label="رمز عبور" secret value={item.password ?? ""} onChangeText={(v) => set("password", v)}
            right={<IconButton icon="sparkles" label="ساخت رمز قوی" color={colors.gold} onPress={() => set("password", generatePassword(DEFAULT_GENERATOR))} />} />
          <StrengthBar password={item.password ?? ""} />
          <Field label="نشانی سایت" value={item.url ?? ""} onChangeText={(v) => set("url", v)} keyboardType="url" />
        </>
      ) : null}
      {item.type === "note" ? <Field label="متن یادداشت" multiline value={item.text ?? ""} onChangeText={(v) => set("text", v)} /> : null}
      {item.type === "card" ? (
        <>
          <Field label="نام بانک" value={item.bank ?? ""} onChangeText={(v) => set("bank", v)} />
          <Field label="نام دارندهٔ کارت" value={item.holder ?? ""} onChangeText={(v) => set("holder", v)} />
          <Field label="شمارهٔ کارت" value={item.number ?? ""} onChangeText={(v) => set("number", v.replace(/\D/g, "").slice(0, 19))} keyboardType="number-pad" />
          <Field label="تاریخ انقضا (مثلاً ۱۴۰۸/۰۵)" value={item.expiry ?? ""} onChangeText={(v) => set("expiry", v)} />
          <Field label="CVV2" secret value={item.cvv2 ?? ""} onChangeText={(v) => set("cvv2", v.replace(/\D/g, "").slice(0, 5))} keyboardType="number-pad" />
          <Field label="رمز کارت" secret value={item.pin ?? ""} onChangeText={(v) => set("pin", v.replace(/\D/g, "").slice(0, 12))} keyboardType="number-pad" />
          <Field label="شمارهٔ شبا" value={item.sheba ?? ""} onChangeText={(v) => set("sheba", v)} />
        </>
      ) : null}
      {item.type !== "note" ? <Field label="توضیحات" multiline value={item.note ?? ""} onChangeText={(v) => set("note", v)} /> : null}
      <Button label="ذخیره" disabled={!valid} onPress={() => onSave({ ...item, title: item.title.trim() })} />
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
        <Text selectable={!secret} style={{ color: colors.text, fontSize: 16, flex: 1, textAlign: "right", writingDirection: "ltr" }}>{display}</Text>
        {secret ? <IconButton icon={shown ? "eye-off-outline" : "eye-outline"} label={shown ? "پنهان کردن" : "نمایش"} onPress={() => setShown((v) => !v)} /> : null}
        {copy ? <IconButton icon="copy-outline" label={`کپی ${label}`} color={colors.teal} onPress={() => { void copySecret(value).then(() => toast(secret && prefs.clipboardSeconds > 0 ? `کپی شد؛ پس از ${prefs.clipboardSeconds} ثانیه پاک می‌شود` : "کپی شد")); }} /> : null}
      </View>
    </View>
  );
}

export function ItemDetail({ item, onClose, onEdit, onDelete, onFavorite }: { item: VaultItem | null; onClose: () => void; onEdit: () => void; onDelete: () => void; onFavorite: () => void }) {
  if (!item) return null;
  const confirmDelete = () => Alert.alert("حذف", `«${item.title}» برای همیشه حذف شود؟`, [{ text: "انصراف", style: "cancel" }, { text: "حذف", style: "destructive", onPress: onDelete }]);
  return (
    <Sheet visible onClose={onClose} title={item.title}>
      <Text style={{ color: colors.muted, textAlign: "right", marginBottom: 4 }}>{ITEM_TYPE_LABEL[item.type]} · {item.category}</Text>
      {item.type === "login" ? (
        <>
          <Row label="نام کاربری" value={item.username} copy />
          <Row label="رمز عبور" value={item.password} secret copy />
          <Row label="نشانی سایت" value={item.url} copy />
        </>
      ) : null}
      {item.type === "note" ? <Row label="یادداشت" value={item.text} copy /> : null}
      {item.type === "card" ? (
        <>
          <Row label="بانک" value={item.bank} />
          <Row label="دارنده" value={item.holder} />
          {item.number ? <Row label="شمارهٔ کارت" value={formatCard(item.number)} copy /> : null}
          <Row label="انقضا" value={item.expiry} />
          <Row label="CVV2" value={item.cvv2} secret copy />
          <Row label="رمز کارت" value={item.pin} secret copy />
          <Row label="شبا" value={item.sheba} copy />
        </>
      ) : null}
      {item.type !== "note" ? <Row label="توضیحات" value={item.note} /> : null}
      <View style={{ flexDirection: "row-reverse", gap: 10, marginTop: 16 }}>
        <Button style={{ flex: 1 }} kind="ghost" icon="create-outline" label="ویرایش" onPress={onEdit} />
        <Button style={{ flex: 1 }} kind="ghost" icon={item.favorite ? "star" : "star-outline"} label={item.favorite ? "حذف از برگزیده" : "برگزیده"} onPress={onFavorite} />
      </View>
      <Button style={{ marginTop: 10 }} kind="danger" icon="trash-outline" label="حذف" onPress={confirmDelete} />
    </Sheet>
  );
}

export function ItemRow({ item, onPress }: { item: VaultItem; onPress: () => void }) {
  const icon = item.type === "login" ? "key" : item.type === "note" ? "document-text" : "card";
  const sub = item.type === "login" ? item.username : item.type === "card" ? (item.number ? maskNumber(item.number) : item.bank) : (item.text ?? "").slice(0, 40);
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ flexDirection: "row-reverse", alignItems: "center", gap: 12, backgroundColor: pressed ? colors.cardAlt : colors.card, borderRadius: 14, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: colors.border })}>
      <View style={{ width: 42, height: 42, borderRadius: 12, backgroundColor: colors.cardAlt, alignItems: "center", justifyContent: "center" }}>
        <Ionicons name={icon} size={22} color={colors.teal} />
      </View>
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={{ color: colors.text, fontSize: 16, fontWeight: "600", textAlign: "right" }}>{item.title}</Text>
        {sub ? <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 13, textAlign: "right", writingDirection: "ltr" }}>{sub}</Text> : null}
      </View>
      {item.favorite ? <Ionicons name="star" size={18} color={colors.gold} /> : null}
    </Pressable>
  );
}
