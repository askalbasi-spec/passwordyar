import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as ScreenCapture from "expo-screen-capture";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { I18nManager, Platform, View } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { RecoveryKeyScreen, SetupScreen, UnlockScreen } from "@/components/LockScreens";
import { setupNotificationHandler } from "@/lib/reminders";
import { SessionProvider, useSession } from "@/lib/session";
import { colors } from "@/lib/theme";

// چینش اپ دستی RTL نوشته شده؛ RTL خودکار سیستم باعث دوبار وارونه‌شدن می‌شود.
if (Platform.OS !== "web") {
  I18nManager.allowRTL(false);
  I18nManager.forceRTL(false);
}
SplashScreen.preventAutoHideAsync().catch(() => undefined);
setupNotificationHandler();

function Gate() {
  const { state, recoveryToShow } = useSession();
  if (state === "loading") return <View style={{ flex: 1, backgroundColor: colors.bg }} />;
  if (state === "setup") return <SetupScreen />;
  if (state === "locked") return <UnlockScreen />;
  if (recoveryToShow) return <RecoveryKeyScreen />;
  return (
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
      <Stack.Screen name="(tabs)" />
    </Stack>
  );
}

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    Plex_400Regular: require("../assets/fonts/IBMPlexSansArabic-Regular.ttf"),
    Plex_500Medium: require("../assets/fonts/IBMPlexSansArabic-Medium.ttf"),
    Plex_600SemiBold: require("../assets/fonts/IBMPlexSansArabic-SemiBold.ttf"),
    Plex_700Bold: require("../assets/fonts/IBMPlexSansArabic-Bold.ttf"),
  });
  useEffect(() => {
    if (fontsLoaded || fontError) SplashScreen.hideAsync().catch(() => undefined);
  }, [fontsLoaded, fontError]);
  // جلوگیری از اسکرین‌شات و دیده‌شدن در لیست برنامه‌های اخیر
  useEffect(() => { ScreenCapture.preventScreenCaptureAsync().catch(() => undefined); }, []);
  if (!fontsLoaded && !fontError) return null;
  return (
    <SafeAreaProvider>
      <SessionProvider>
        <Gate />
        <StatusBar style="light" />
      </SessionProvider>
    </SafeAreaProvider>
  );
}
