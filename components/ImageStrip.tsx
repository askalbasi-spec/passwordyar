import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import { Alert, Image, Modal, Pressable, ToastAndroid, View } from "react-native";

import { pickImageBase64 } from "@/lib/images";
import { useSession } from "@/lib/session";
import { colors } from "@/lib/theme";
import { MAX_IMAGES } from "@/lib/vault/types";
import { Text } from "./text";

function useImage(id: string): string | null {
  const { getImage } = useSession();
  const [data, setData] = useState<string | null>(null);
  useEffect(() => {
    let alive = true;
    void getImage(id).then((b64) => { if (alive) setData(b64); });
    return () => { alive = false; };
  }, [id, getImage]);
  return data;
}

function Thumb({ id, onPress, onRemove }: { id: string; onPress: () => void; onRemove?: () => void }) {
  const data = useImage(id);
  return (
    <View style={{ width: 96, height: 96 }}>
      <Pressable accessibilityRole="imagebutton" accessibilityLabel="نمایش تصویر" onPress={onPress} style={{ flex: 1, borderRadius: 12, overflow: "hidden", backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
        {data ? <Image source={{ uri: `data:image/jpeg;base64,${data}` }} style={{ flex: 1 }} resizeMode="cover" /> : <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}><Ionicons name="image-outline" size={26} color={colors.muted} /></View>}
      </Pressable>
      {onRemove ? (
        <Pressable accessibilityRole="button" accessibilityLabel="حذف تصویر" onPress={onRemove} hitSlop={6} style={{ position: "absolute", top: -6, left: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: colors.danger, alignItems: "center", justifyContent: "center" }}>
          <Ionicons name="close" size={16} color="#fff" />
        </Pressable>
      ) : null}
    </View>
  );
}

function Viewer({ id, onClose }: { id: string | null; onClose: () => void }) {
  const data = useImage(id ?? "");
  return (
    <Modal visible={!!id} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.95)", justifyContent: "center" }} accessibilityLabel="بستن">
        {data ? <Image source={{ uri: `data:image/jpeg;base64,${data}` }} style={{ width: "100%", height: "85%" }} resizeMode="contain" /> : null}
      </Pressable>
    </Modal>
  );
}

/** نمایش تصاویر یک مورد (بدون ویرایش). */
export function ImageGallery({ ids }: { ids: string[] }) {
  const [open, setOpen] = useState<string | null>(null);
  if (ids.length === 0) return null;
  return (
    <View style={{ marginTop: 12 }}>
      <Text style={{ color: colors.muted, fontSize: 12, textAlign: "right", marginBottom: 6 }}>تصاویر</Text>
      <View style={{ flexDirection: "row-reverse", gap: 10 }}>
        {ids.map((id) => <Thumb key={id} id={id} onPress={() => setOpen(id)} />)}
      </View>
      <Viewer id={open} onClose={() => setOpen(null)} />
    </View>
  );
}

/** افزودن و حذف تصاویر (حداکثر ۳)؛ تصاویر تازه بلافاصله رمزنگاری و ذخیره می‌شوند. */
export function ImageEditor({ ids, onChange, onAdded }: { ids: string[]; onChange: (ids: string[]) => void; onAdded: (id: string) => void }) {
  const { addImage } = useSession();
  const [open, setOpen] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async (source: "camera" | "gallery") => {
    setBusy(true);
    try {
      const b64 = await pickImageBase64(source);
      if (b64) {
        const id = addImage(b64);
        onAdded(id);
        onChange([...ids, id]);
      }
    } catch (e) {
      ToastAndroid.show(e instanceof Error ? e.message : "افزودن تصویر ناموفق بود.", ToastAndroid.LONG);
    } finally {
      setBusy(false);
    }
  };
  const choose = () => Alert.alert("افزودن تصویر", "تصویر از کجا اضافه شود؟", [
    { text: "دوربین", onPress: () => void add("camera") },
    { text: "گالری", onPress: () => void add("gallery") },
    { text: "انصراف", style: "cancel" },
  ]);

  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={{ color: colors.muted, fontSize: 13, textAlign: "right", marginBottom: 6 }}>تصاویر (حداکثر {MAX_IMAGES.toLocaleString("fa-IR")} عکس)</Text>
      <View style={{ flexDirection: "row-reverse", gap: 10, flexWrap: "wrap" }}>
        {ids.map((id) => <Thumb key={id} id={id} onPress={() => setOpen(id)} onRemove={() => onChange(ids.filter((x) => x !== id))} />)}
        {ids.length < MAX_IMAGES ? (
          <Pressable accessibilityRole="button" accessibilityLabel="افزودن تصویر" disabled={busy} onPress={choose}
            style={{ width: 96, height: 96, borderRadius: 12, borderWidth: 1, borderStyle: "dashed", borderColor: colors.tealDark, alignItems: "center", justifyContent: "center", opacity: busy ? 0.5 : 1 }}>
            <Ionicons name="camera" size={26} color={colors.teal} />
            <Text style={{ color: colors.muted, fontSize: 11, marginTop: 2 }}>{busy ? "در حال پردازش…" : "افزودن"}</Text>
          </Pressable>
        ) : null}
      </View>
      <Viewer id={open} onClose={() => setOpen(null)} />
    </View>
  );
}
