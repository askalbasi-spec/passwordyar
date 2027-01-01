import type { ExpoConfig } from "expo/config";

// شناسهٔ بستهٔ اندروید؛ بعد از اولین انتشار قابل تغییر نیست. با متغیر ANDROID_PACKAGE جایگزین می‌شود.
const bundleId = (process.env.ANDROID_PACKAGE || "ir.passwordyar.app")
  .toLowerCase()
  .replace(/[^a-z0-9.]/g, "")
  .replace(/\.+/g, ".")
  .replace(/^\.+|\.+$/g, "")
  .split(".")
  .map((segment) => (/^[a-z]/.test(segment) ? segment : `x${segment}`))
  .join(".");

const config: ExpoConfig = {
  name: "پسوردیار",
  slug: "passwordyar",
  version: "1.0.0",
  orientation: "portrait",
  icon: "./assets/images/icon.png",
  scheme: "passwordyar",
  userInterfaceStyle: "automatic",
  ios: {
    supportsTablet: true,
    bundleIdentifier: bundleId,
    infoPlist: { ITSAppUsesNonExemptEncryption: false },
  },
  android: {
    adaptiveIcon: {
      backgroundColor: "#000000",
      foregroundImage: "./assets/images/android-icon-foreground.png",
      backgroundImage: "./assets/images/android-icon-background.png",
      monochromeImage: "./assets/images/android-icon-monochrome.png",
    },
    predictiveBackGestureEnabled: false,
    package: bundleId,
    versionCode: Number(process.env.ANDROID_VERSION_CODE || 1),
    permissions: ["USE_BIOMETRIC", "USE_FINGERPRINT", "VIBRATE"],
    blockedPermissions: ["READ_EXTERNAL_STORAGE", "WRITE_EXTERNAL_STORAGE", "RECORD_AUDIO"],
  },
  plugins: [
    "expo-asset",
    "expo-router",
    "expo-secure-store",
    "expo-status-bar",
    "expo-sharing",
    "expo-document-picker",
    ["expo-local-authentication", { faceIDPermission: false }],
    ["expo-image-picker", { cameraPermission: "برای عکس‌گرفتن از کارت، مدارک و اسناد و ذخیرهٔ رمزنگاری‌شدهٔ آن‌ها به دوربین نیاز است.", photosPermission: false, microphonePermission: false }],
    ["expo-location", { locationWhenInUsePermission: "برای ثبت موقعیت مکانی آدرس‌ها به موقعیت شما نیاز است." }],
    "expo-notifications",
    "./plugins/withSecureAndroid",
    [
      "expo-splash-screen",
      {
        image: "./assets/images/splash-icon.png",
        imageWidth: 200,
        resizeMode: "contain",
        backgroundColor: "#000000",
        dark: { backgroundColor: "#000000" },
      },
    ],
    [
      "expo-build-properties",
      {
        android: {
          buildArchs: ["armeabi-v7a", "arm64-v8a"],
          minSdkVersion: 24,
          enableMinifyInReleaseBuilds: false,
          enableShrinkResourcesInReleaseBuilds: false,
        },
      },
    ],
  ],
  experiments: { typedRoutes: true, reactCompiler: true },
};

export default config;
