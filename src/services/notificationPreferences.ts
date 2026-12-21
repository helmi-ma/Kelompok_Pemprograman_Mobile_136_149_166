import * as SecureStore from "expo-secure-store";

const NOTIFICATION_PREFERENCE_KEY = "notification_enabled";

export async function getNotificationPreference(): Promise<boolean | null> {
  const value = await SecureStore.getItemAsync(
    NOTIFICATION_PREFERENCE_KEY
  );

  if (value === null) return null;

  return value === "true";
}

export async function setNotificationPreference(
  enabled: boolean
): Promise<void> {
  await SecureStore.setItemAsync(
    NOTIFICATION_PREFERENCE_KEY,
    String(enabled)
  );
}
