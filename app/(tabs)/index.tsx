import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Alert, Image, Pressable, ScrollView, ToastAndroid, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { blankItem, ItemDetail, ItemEditor, ItemRow } from "@/components/ItemSheets";
import { Button, Card, Chip, Field, IconButton, Notice, Sheet, useKeyboardHeight } from "@/components/ui";
import { Text } from "@/components/text";
import { pickImageBase64 } from "@/lib/images";
import { defaultRandom } from "@/lib/vault/crypto";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { allCategories, findCategory, parseCustomFields, type CategoryDef } from "@/lib/vault/schema";
import type { ItemInput } from "@/lib/vault/types";
import { addCustomCategory, addItem, countByCategory, deleteItem, healthReport, makeId, removeCustomCategory, searchItems, toggleFavorite, updateItem } from "@/lib/vault/vault";

type Doc = ReturnType<typeof addItem>;

export default function VaultScreen() {
  const { vault, save, avatar, prefs, setPrefs, setAvatar, discardImages } = useSession();
  const [profile, setProfile] = useState(false);
  const [nameDraft, setNameDraft] = useState("");
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState<string | null>(null);
  const [favOnly, setFavOnly] = useState(false);
  const [picker, setPicker] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const [newFields, setNewFields] = useState("");
  const [editing, setEditing] = useState<{ id: string | null; input: ItemInput } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const custom = vault.customCategories;
  const cats = useMemo(() => allCategories(custom), [custom]);
  const counts = useMemo(() => countByCategory(vault.items, custom), [vault.items, custom]);
  const health = useMemo(() => healthReport(vault.items, custom), [vault.items, custom]);
  const searching = query.trim().length > 0 || favOnly || active !== null;
  const items = useMemo(() => searchItems(vault.items, { query, category: active ?? "all", favoritesOnly: favOnly }, custom), [vault.items, query, active, favOnly, custom]);
  const open = vault.items.find((i) => i.id === openId);
  const activeCat: CategoryDef | undefined = active ? findCategory(active, custom) : undefined;
  const issues = health.weak.length + health.reused.length + health.old.length + health.expiring.length;

  const run = async (next: Doc) => {
    try { setError(""); await save(next); } catch { setError("ذخیره‌سازی ناموفق بود؛ شاید حافظهٔ گوشی پر است."); }
  };
  const startNew = (cat: string) => { setPicker(false); setEditing({ id: null, input: blankItem(cat) }); };
  const createCustom = () => {
    const fields = parseCustomFields(newFields);
    if (!newName.trim() || fields.length === 0) return;
    const id = `custom:${makeId(defaultRandom).slice(0, 8)}`;
    void run(addCustomCategory(vault, { id, label: newName.trim(), fields }));
    setCreating(false); setNewName(""); setNewFields("");
  };
  const deleteCustom = (id: string, label: string) => {
    if (vault.items.some((i) => i.category === id)) { Alert.alert("حذف مخزن", "ابتدا موارد این مخزن را حذف کنید."); return; }
    Alert.alert("حذف مخزن", `مخزن «${label}» حذف شود؟`, [{ text: "انصراف", style: "cancel" }, { text: "حذف", style: "destructive", onPress: () => { setActive(null); void run(removeCustomCategory(vault, id)); } }]);
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: 16 }}>
        {activeCat ? (
          <View style={{ flexDirection: "row-reverse", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <IconButton icon="arrow-forward" label="بازگشت" onPress={() => setActive(null)} />
            <Text style={{ color: colors.teal, fontSize: 22, fontWeight: "700", textAlign: "right", flex: 1 }}>{activeCat.label}</Text>
            {activeCat.custom ? <IconButton icon="trash-outline" color={colors.danger} label="حذف مخزن" onPress={() => deleteCustom(activeCat.id, activeCat.label)} /> : null}
          </View>
        ) : (
          <Pressable accessibilityRole="button" accessibilityLabel="ویرایش پروفایل" onPress={() => { setNameDraft(prefs.profileName); setProfile(true); }}
            style={{ flexDirection: "row-reverse", alignItems: "center", gap: 12, marginBottom: 10 }}>
            <View style={{ width: 56, height: 56, borderRadius: 28, overflow: "hidden", borderWidth: 2, borderColor: colors.teal, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }}>
              {avatar ? <Image source={{ uri: `data:image/jpeg;base64,${avatar}` }} style={{ width: 56, height: 56 }} /> : <Ionicons name="person" size={28} color={colors.teal} />}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.text, fontSize: 19, fontWeight: "700", textAlign: "right" }}>{prefs.profileName ? `سلام، ${prefs.profileName}` : "نام خود را وارد کنید"}</Text>
              <Text style={{ color: colors.teal, textAlign: "right", fontSize: 13 }}>پسوردیار · خزانهٔ امن اطلاعات شما</Text>
            </View>
            <Ionicons name="create-outline" size={20} color={colors.muted} />
          </Pressable>
        )}
        <Field label="" placeholder="جست‌وجو در خزانهٔ امن…" value={query} onChangeText={setQuery} />
      </View>

      <ScrollView contentContainerStyle={{ padding: 16, paddingTop: 0, paddingBottom: 120 + kb }} keyboardShouldPersistTaps="handled">
        {error ? <Notice tone="error" text={error} /> : null}
        {!searching ? (
          <>
            <Card style={{ flexDirection: "row-reverse", justifyContent: "space-between", alignItems: "center" }}>
              <View>
                <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right" }}>اطلاعات ذخیره‌شده</Text>
                <Text style={{ color: colors.text, fontSize: 28, fontWeight: "700", textAlign: "right" }}>{vault.items.length}</Text>
              </View>
              <View style={{ alignItems: "flex-start" }}>
                <Text style={{ color: colors.muted, fontSize: 12 }}>امنیت خزانه</Text>
                <Text style={{ color: issues === 0 ? colors.ok : colors.gold, fontWeight: "700" }}>{issues === 0 ? "قفل فعال · بدون هشدار" : `قفل فعال · ${issues} هشدار`}</Text>
              </View>
            </Card>
            <Text style={{ color: colors.text, fontWeight: "700", textAlign: "right", marginVertical: 8 }}>مخازن اطلاعات</Text>
            <View style={{ flexDirection: "row-reverse", flexWrap: "wrap", gap: 10 }}>
              {counts.map(({ category, count }) => (
                <Pressable key={category.id} accessibilityRole="button" accessibilityLabel={category.label} onPress={() => setActive(category.id)}
                  style={({ pressed }) => ({ width: "31%", minHeight: 104, alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: pressed ? colors.cardAlt : colors.card, borderRadius: 16, borderWidth: 1, borderColor: count ? colors.tealDark : colors.border, padding: 8 })}>
                  <Ionicons name={category.icon} size={28} color={colors.teal} />
                  <Text numberOfLines={2} style={{ color: colors.text, fontSize: 12, textAlign: "center" }}>{category.label}</Text>
                  {count ? <Text style={{ color: colors.gold, fontSize: 12 }}>{count}</Text> : null}
                </Pressable>
              ))}
              <Pressable accessibilityRole="button" onPress={() => setCreating(true)}
                style={{ width: "31%", minHeight: 104, alignItems: "center", justifyContent: "center", gap: 6, borderRadius: 16, borderWidth: 1, borderStyle: "dashed", borderColor: colors.tealDark, padding: 8 }}>
                <Ionicons name="add-circle-outline" size={28} color={colors.teal} />
                <Text style={{ color: colors.text, fontSize: 12, textAlign: "center" }}>مخزن جدید</Text>
              </Pressable>
            </View>
            {vault.items.length > 0 ? (
              <View style={{ marginTop: 16 }}>
                <Chip label="★ برگزیده‌ها" active={false} onPress={() => setFavOnly(true)} />
              </View>
            ) : null}
          </>
        ) : (
          <>
            {active || favOnly ? (
              <View style={{ flexDirection: "row-reverse", gap: 8, marginBottom: 8 }}>
                <Chip label="★ برگزیده" active={favOnly} onPress={() => setFavOnly((v) => !v)} />
                {favOnly && !active ? <Chip label="همه" active={false} onPress={() => setFavOnly(false)} /> : null}
              </View>
            ) : null}
            {items.length === 0 ? (
              <Text style={{ color: colors.muted, textAlign: "center", marginTop: 40, lineHeight: 26 }}>
                {activeCat ? `هنوز موردی در «${activeCat.label}» نیست.\nبا دکمهٔ + اضافه کنید.` : "موردی پیدا نشد."}
              </Text>
            ) : items.map((item) => <ItemRow key={item.id} item={item} custom={custom} onPress={() => setOpenId(item.id)} />)}
          </>
        )}
      </ScrollView>

      <Pressable accessibilityRole="button" accessibilityLabel="افزودن" onPress={() => (activeCat ? startNew(activeCat.id) : setPicker(true))}
        style={{ position: "absolute", bottom: 24, left: 20, width: 60, height: 60, borderRadius: 30, backgroundColor: colors.teal, alignItems: "center", justifyContent: "center", elevation: 6 }}>
        <Ionicons name="add" size={32} color={colors.onPrimary} />
      </Pressable>

      <Sheet visible={profile} onClose={() => setProfile(false)} title="پروفایل">
        <View style={{ alignItems: "center", marginBottom: 12 }}>
          <View style={{ width: 96, height: 96, borderRadius: 48, overflow: "hidden", borderWidth: 2, borderColor: colors.teal, backgroundColor: colors.card, alignItems: "center", justifyContent: "center" }}>
            {avatar ? <Image source={{ uri: `data:image/jpeg;base64,${avatar}` }} style={{ width: 96, height: 96 }} /> : <Ionicons name="person" size={48} color={colors.teal} />}
          </View>
        </View>
        <Field label="نام شما" value={nameDraft} onChangeText={setNameDraft} autoCapitalize="words" />
        <View style={{ flexDirection: "row-reverse", gap: 8, marginBottom: 8 }}>
          {(["gallery", "camera"] as const).map((src) => (
            <Button key={src} style={{ flex: 1 }} kind="ghost" icon={src === "camera" ? "camera" : "images"} label={src === "camera" ? "دوربین" : "گالری"}
              onPress={() => void pickImageBase64(src, 256, 0.7).then((b) => { if (b) void setAvatar(b); }).catch((e: Error) => ToastAndroid.show(e.message, ToastAndroid.LONG))} />
          ))}
        </View>
        {avatar ? <Button kind="danger" label="حذف عکس" onPress={() => void setAvatar(null)} style={{ marginBottom: 8 }} /> : null}
        <Button label="ذخیره" onPress={() => { void setPrefs({ profileName: nameDraft.trim() }); setProfile(false); }} />
      </Sheet>

      <Sheet visible={picker} onClose={() => setPicker(false)} title="در کدام مخزن اضافه شود؟">
        {cats.map((c) => (
          <Button key={c.id} style={{ marginBottom: 8 }} kind="ghost" icon={c.icon} label={c.label} onPress={() => startNew(c.id)} />
        ))}
      </Sheet>

      <Sheet visible={creating} onClose={() => setCreating(false)} title="مخزن سفارشی جدید">
        <Notice tone="info" text={"نام مخزن را بنویسید و فیلدها را هر کدام در یک خط. اگر فیلدی محرمانه است (مثل رمز)، اول خط یک * بگذارید."} />
        <Field label="نام مخزن (مثلاً اطلاعات دفتر مهندسی)" value={newName} onChangeText={setNewName} />
        <Field label={"فیلدها (هر خط یکی)\nمثال:\nسامانه\nنام کاربری\n*رمز عبور"} multiline value={newFields} onChangeText={setNewFields} />
        <Button label="ساخت مخزن" disabled={!newName.trim() || parseCustomFields(newFields).length === 0} onPress={createCustom} />
      </Sheet>

      <ItemEditor visible={!!editing} initial={editing?.input ?? null} custom={custom} onClose={() => setEditing(null)}
        onSave={(input) => {
          const id = editing?.id;
          setEditing(null);
          void run(id ? updateItem(vault, id, input) : addItem(vault, input, makeId(defaultRandom)));
        }} />

      <ItemDetail item={open && !editing ? open : null} custom={custom} onClose={() => setOpenId(null)}
        onEdit={() => { if (open) { const { id, createdAt, updatedAt, ...input } = open; void createdAt; void updatedAt; setEditing({ id, input }); } }}
        onFavorite={() => open && void run(toggleFavorite(vault, open.id))}
        onDelete={() => { if (open) { setOpenId(null); discardImages(open.images ?? []); void run(deleteItem(vault, open.id)); } }} />
    </View>
  );
}
