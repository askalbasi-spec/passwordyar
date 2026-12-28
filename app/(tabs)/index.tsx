import { Ionicons } from "@expo/vector-icons";
import { useMemo, useState } from "react";
import { Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { blankItem, ItemDetail, ItemEditor, ItemRow } from "@/components/ItemSheets";
import { Chip, Field, IconButton, Notice, Sheet, Button } from "@/components/ui";
import { Text } from "@/components/text";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { CATEGORIES, ITEM_TYPE_LABEL, type ItemInput, type ItemType, type VaultItem } from "@/lib/vault/types";
import { addItem, deleteItem, healthReport, makeId, searchItems, toggleFavorite, updateItem } from "@/lib/vault/vault";
import { defaultRandom } from "@/lib/vault/crypto";
import { useKeyboardHeight } from "@/components/ui";

export default function VaultScreen() {
  const { vault, save } = useSession();
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [favOnly, setFavOnly] = useState(false);
  const [chooser, setChooser] = useState(false);
  const [editing, setEditing] = useState<{ id: string | null; input: ItemInput } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const items = useMemo(() => searchItems(vault.items, { query, category, favoritesOnly: favOnly }), [vault.items, query, category, favOnly]);
  const health = useMemo(() => healthReport(vault.items), [vault.items]);
  const open: VaultItem | undefined = vault.items.find((i) => i.id === openId);
  const run = async (next: ReturnType<typeof addItem>) => {
    try { setError(""); await save(next); } catch { setError("ذخیره‌سازی ناموفق بود؛ شاید حافظهٔ گوشی پر است."); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: 16 }}>
        <Text style={{ color: colors.text, fontSize: 22, fontWeight: "700", textAlign: "right", marginBottom: 10 }}>گاوصندوق</Text>
        <Field label="" placeholder="جست‌وجو در عنوان، نام کاربری، سایت…" value={query} onChangeText={setQuery} />
      </View>
      <View style={{ height: 44 }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, flexDirection: "row-reverse" }}>
          <Chip label="همه" active={category === "all" && !favOnly} onPress={() => { setCategory("all"); setFavOnly(false); }} />
          <Chip label="★ برگزیده" active={favOnly} onPress={() => setFavOnly((v) => !v)} />
          {CATEGORIES.map((c) => <Chip key={c} label={c} active={category === c} onPress={() => setCategory(category === c ? "all" : c)} />)}
        </ScrollView>
      </View>
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 120 + kb }} keyboardShouldPersistTaps="handled">
        {error ? <Notice tone="error" text={error} /> : null}
        {health.total > 0 && (health.weak.length > 0 || health.reused.length > 0) ? (
          <Notice text={`سلامت رمزها ${health.score}٪ — ${health.weak.length} رمز ضعیف و ${health.reused.length} گروه رمز تکراری دارید. بهتر است آن‌ها را عوض کنید.`} />
        ) : null}
        {items.length === 0 ? (
          <Text style={{ color: colors.muted, textAlign: "center", marginTop: 48, lineHeight: 26 }}>
            {vault.items.length === 0 ? "گاوصندوق خالی است.\nبا دکمهٔ + اولین رمز یا کارت خود را اضافه کنید." : "موردی پیدا نشد."}
          </Text>
        ) : items.map((item) => <ItemRow key={item.id} item={item} onPress={() => setOpenId(item.id)} />)}
      </ScrollView>

      <Pressable accessibilityRole="button" accessibilityLabel="افزودن" onPress={() => setChooser(true)}
        style={{ position: "absolute", bottom: 24, left: 20, width: 60, height: 60, borderRadius: 30, backgroundColor: colors.teal, alignItems: "center", justifyContent: "center", elevation: 6 }}>
        <Ionicons name="add" size={32} color="#04201C" />
      </Pressable>

      <Sheet visible={chooser} onClose={() => setChooser(false)} title="چه چیزی اضافه شود؟">
        {(["login", "card", "note"] as ItemType[]).map((t) => (
          <Button key={t} style={{ marginBottom: 10 }} kind="ghost" icon={t === "login" ? "key" : t === "card" ? "card" : "document-text"} label={ITEM_TYPE_LABEL[t]}
            onPress={() => { setChooser(false); setEditing({ id: null, input: blankItem(t) }); }} />
        ))}
      </Sheet>

      <ItemEditor visible={!!editing} initial={editing?.input ?? null} onClose={() => setEditing(null)}
        onSave={(input) => {
          const id = editing?.id;
          setEditing(null);
          void run(id ? updateItem(vault, id, input) : addItem(vault, input, makeId(defaultRandom)));
        }} />

      <ItemDetail item={open && !editing ? open : null} onClose={() => setOpenId(null)}
        onEdit={() => { if (open) { const { id, createdAt, updatedAt, ...input } = open; void createdAt; void updatedAt; setEditing({ id, input }); } }}
        onFavorite={() => open && void run(toggleFavorite(vault, open.id))}
        onDelete={() => { if (open) { setOpenId(null); void run(deleteItem(vault, open.id)); } }} />
    </View>
  );
}
