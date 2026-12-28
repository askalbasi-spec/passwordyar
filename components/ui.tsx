import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState, type ReactNode } from "react";
import { Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type TextInputProps, type ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { colors } from "@/lib/theme";
import { estimateStrength } from "@/lib/vault/strength";
import { FONT_REGULAR, scaledSize, Text } from "./text";

export function useKeyboardHeight(): number {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const show = Keyboard.addListener("keyboardDidShow", (e) => setHeight(e.endCoordinates.height));
    const hide = Keyboard.addListener("keyboardDidHide", () => setHeight(0));
    return () => { show.remove(); hide.remove(); };
  }, []);
  return height;
}

export function Screen({ children, scroll = true, title, right }: { children: ReactNode; scroll?: boolean; title?: string; right?: ReactNode }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  const header = title ? (
    <View style={styles.header}>
      {right}
      <Text style={styles.title}>{title}</Text>
    </View>
  ) : null;
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top + 8 }}>
      {header}
      {scroll ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: kb + 32 }}>{children}</ScrollView>
      ) : children}
    </View>
  );
}

export function Button({ label, onPress, kind = "primary", icon, disabled, style }: { label: string; onPress: () => void; kind?: "primary" | "ghost" | "danger"; icon?: keyof typeof Ionicons.glyphMap; disabled?: boolean; style?: ViewStyle }) {
  const bg = kind === "primary" ? colors.teal : kind === "danger" ? "transparent" : colors.cardAlt;
  const fg = kind === "primary" ? "#04201C" : kind === "danger" ? colors.danger : colors.text;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.8 : 1, borderColor: kind === "danger" ? colors.danger : "transparent", borderWidth: kind === "danger" ? 1 : 0 }, style]}>
      {icon ? <Ionicons name={icon} size={20} color={fg} /> : null}
      <Text style={{ color: fg, fontWeight: "700", fontSize: 15 }}>{label}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, color = colors.text }: { icon: keyof typeof Ionicons.glyphMap; onPress: () => void; label: string; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8} style={styles.iconButton}>
      <Ionicons name={icon} size={22} color={color} />
    </Pressable>
  );
}

export function Field({ label, secret, multiline, right, ...rest }: TextInputProps & { label: string; secret?: boolean; right?: ReactNode }) {
  const [hidden, setHidden] = useState(!!secret);
  return (
    <View style={{ marginBottom: 12 }}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.inputWrap}>
        {secret ? (
          <Pressable accessibilityRole="button" accessibilityLabel={hidden ? "نمایش" : "پنهان کردن"} onPress={() => setHidden((v) => !v)} hitSlop={8}>
            <Ionicons name={hidden ? "eye-outline" : "eye-off-outline"} size={22} color={colors.muted} />
          </Pressable>
        ) : null}
        {right}
        <TextInput
          {...rest}
          multiline={multiline}
          secureTextEntry={secret && hidden}
          autoCapitalize="none"
          autoCorrect={false}
          placeholderTextColor={colors.muted}
          style={[styles.input, { fontFamily: FONT_REGULAR, fontSize: scaledSize(15), minHeight: multiline ? 90 : undefined, textAlignVertical: multiline ? "top" : "center" }]}
        />
      </View>
    </View>
  );
}

export function StrengthBar({ password }: { password: string }) {
  if (!password) return null;
  const s = estimateStrength(password);
  const tone = [colors.danger, colors.danger, colors.gold, colors.ok, colors.ok][s.level];
  return (
    <View style={{ marginBottom: 12 }}>
      <View style={{ flexDirection: "row-reverse", gap: 4 }}>
        {[0, 1, 2, 3].map((i) => <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: i < Math.max(1, s.level) ? tone : colors.border }} />)}
      </View>
      <Text style={{ color: tone, fontSize: 12, marginTop: 4, textAlign: "right" }}>قدرت رمز: {s.label}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress}
      style={[styles.chip, { backgroundColor: active ? colors.teal : colors.card, borderColor: active ? colors.teal : colors.border }]}>
      <Text style={{ color: active ? "#04201C" : colors.text, fontSize: 13, fontWeight: active ? "700" : "400" }}>{label}</Text>
    </Pressable>
  );
}

export function Sheet({ visible, onClose, title, children }: { visible: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const kb = useKeyboardHeight();
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: "rgba(0,0,0,0.55)", justifyContent: "flex-end" }}>
        <Pressable style={{ flex: 1 }} onPress={onClose} accessibilityLabel="بستن" />
        <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined}>
          <View style={[styles.sheet, { paddingBottom: insets.bottom + 12, maxHeight: "92%" }]}>
            <View style={styles.header}>
              <IconButton icon="close" label="بستن" onPress={onClose} />
              <Text style={styles.title}>{title}</Text>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: kb + 16 }}>{children}</ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: ViewStyle }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Notice({ text, tone = "warn" }: { text: string; tone?: "warn" | "info" | "error" }) {
  const c = tone === "error" ? colors.danger : tone === "warn" ? colors.gold : colors.teal;
  return (
    <View style={{ borderWidth: 1, borderColor: c, borderRadius: 12, padding: 12, marginBottom: 12, backgroundColor: colors.card }}>
      <Text style={{ color: c, fontSize: 13, lineHeight: 20, textAlign: "right" }}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 16, paddingBottom: 8 },
  title: { color: colors.text, fontSize: 20, fontWeight: "700", textAlign: "right", flex: 1 },
  button: { flexDirection: "row-reverse", alignItems: "center", justifyContent: "center", gap: 8, paddingVertical: 13, paddingHorizontal: 18, borderRadius: 14, minHeight: 48 },
  iconButton: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  label: { color: colors.muted, fontSize: 13, marginBottom: 6, textAlign: "right" },
  inputWrap: { flexDirection: "row", alignItems: "center", gap: 10, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border, borderRadius: 12, paddingHorizontal: 12 },
  input: { flex: 1, color: colors.text, paddingVertical: 11, textAlign: "right", writingDirection: "rtl" },
  chip: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 18, borderWidth: 1 },
  sheet: { backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 16, borderWidth: 1, borderColor: colors.border },
  card: { backgroundColor: colors.card, borderRadius: 16, padding: 14, borderWidth: 1, borderColor: colors.border, marginBottom: 10 },
});
