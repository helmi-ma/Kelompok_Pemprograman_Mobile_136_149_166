import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";

export async function registerPush(): Promise<string | null> {
  if (Platform.OS === "web") throw new Error("Buka halaman ini di iPhone atau Android.");
  const projectId = Constants.easConfig?.projectId || Constants.expoConfig?.extra?.eas?.projectId;
  if (!projectId) throw new Error("Project ID EAS belum ditemukan. Periksa app.json.");

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
    name: "Notifikasi Nongkrongyuk",
    importance: Notifications.AndroidImportance.MAX,
    });
  }
  let permission = await Notifications.getPermissionsAsync();
  if (!permission.granted && permission.canAskAgain) {
    permission = await Notifications.requestPermissionsAsync();
  }
  if (!permission.granted) return null;
 console.log("Platform:", Platform.OS);
console.log("Permission:", permission.status);
console.log("Project ID:", projectId);

try {
  console.log("Memulai generate Expo Push Token...");

  const token = await Notifications.getExpoPushTokenAsync({
    projectId,
  });

  console.log("EXPO PUSH TOKEN:", token.data);

  return token.data;
} catch (error) {
  console.error("GAGAL GENERATE TOKEN:", error);
  throw error;
}
}
