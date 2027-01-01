import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";

export type ImageSource = "camera" | "gallery";

/** تصویر را می‌گیرد، کوچک و فشرده می‌کند (برای صرفه‌جویی در حافظه) و به‌صورت base64 JPEG برمی‌گرداند. */
export async function pickImageBase64(source: ImageSource, maxWidth = 1280, quality = 0.7): Promise<string | null> {
  let result: ImagePicker.ImagePickerResult;
  if (source === "camera") {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error("اجازهٔ دوربین داده نشد. از تنظیمات گوشی فعالش کنید.");
    result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 1 });
  } else {
    result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 1, allowsMultipleSelection: false });
  }
  if (result.canceled || !result.assets[0]) return null;
  const asset = result.assets[0];
  const actions = asset.width > maxWidth ? [{ resize: { width: maxWidth } }] : [];
  const out = await ImageManipulator.manipulateAsync(asset.uri, actions, { compress: quality, format: ImageManipulator.SaveFormat.JPEG, base64: true });
  return out.base64 ?? null;
}
