import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { FONT_REGULAR } from "@/components/text";
import { colors } from "@/lib/theme";

export default function TabsLayout() {
  const insets = useSafeAreaInsets();
  const icon = (name: keyof typeof Ionicons.glyphMap) => ({ color, size }: { color: import("react-native").ColorValue; size: number }) => <Ionicons name={name} size={size} color={color as string} />;
  return (
    <Tabs screenOptions={{
      headerShown: false,
      tabBarActiveTintColor: colors.teal,
      tabBarInactiveTintColor: colors.muted,
      tabBarStyle: { backgroundColor: colors.card, borderTopColor: colors.border, height: 62 + insets.bottom, paddingBottom: insets.bottom + 6, paddingTop: 6 },
      tabBarLabelStyle: { fontFamily: FONT_REGULAR, fontSize: 12 },
    }}>
      <Tabs.Screen name="index" options={{ title: "خزانه", tabBarIcon: icon("shield-checkmark") }} />
      <Tabs.Screen name="health" options={{ title: "سلامت رمزها", tabBarIcon: icon("pulse") }} />
      <Tabs.Screen name="generator" options={{ title: "مولد رمز", tabBarIcon: icon("sparkles") }} />
      <Tabs.Screen name="settings" options={{ title: "تنظیمات", tabBarIcon: icon("settings") }} />
    </Tabs>
  );
}
