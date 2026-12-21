import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { getNotificationPreference } from "@/services/notificationPreferences";

type ReminderType = "visit" | "review";

type ReminderStore = Record<string, string>;

const REMINDER_STORE_KEY = "nongkrongyuk_spot_reminders";

function getReminderKey(
  userId: string,
  cafeId: number,
  type: ReminderType
) {
  return `${userId}:${cafeId}:${type}`;
}

async function readReminderStore(): Promise<ReminderStore> {
  try {
    const raw = await SecureStore.getItemAsync(REMINDER_STORE_KEY);
    return raw ? (JSON.parse(raw) as ReminderStore) : {};
  } catch {
    return {};
  }
}

async function saveReminderStore(store: ReminderStore) {
  await SecureStore.setItemAsync(
    REMINDER_STORE_KEY,
    JSON.stringify(store)
  );
}

async function notificationsAreEnabled() {
  const preference = await getNotificationPreference();
  if (preference !== true) return false;

  const { status } = await Notifications.getPermissionsAsync();
  return status === "granted";
}

async function cancelReminder(
  userId: string,
  cafeId: number,
  type: ReminderType
) {
  const store = await readReminderStore();
  const key = getReminderKey(userId, cafeId, type);
  const notificationId = store[key];

  if (notificationId) {
    await Notifications.cancelScheduledNotificationAsync(notificationId);
    delete store[key];
    await saveReminderStore(store);
  }
}

async function scheduleReminder(
  userId: string,
  cafeId: number,
  cafeName: string,
  type: ReminderType
) {
  if (!userId || !Number.isFinite(cafeId) || cafeId <= 0) return null;
  if (!(await notificationsAreEnabled())) return null;

  const store = await readReminderStore();
  const key = getReminderKey(userId, cafeId, type);

  // Hindari membuat pengingat ganda untuk kafe yang sama.
  if (store[key]) {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    const stillExists = scheduled.some(
      (item) => item.identifier === store[key]
    );

    if (stillExists) return store[key];

    delete store[key];
  }

  // Jeda acak 24–48 jam agar pengingat tidak terasa terlalu sering.
  const seconds =
    Math.floor(Math.random() * (24 * 60 * 60)) + 24 * 60 * 60;

  const isVisitReminder = type === "visit";

  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: isVisitReminder
        ? "Tempat Favorit Menunggumu! 📍"
        : "Jangan Lupa Berikan Ulasan! ⭐",
      body: isVisitReminder
        ? `Yuk, sempatkan berkunjung ke ${cafeName}.`
        : `Bagaimana pengalamanmu di ${cafeName}? Yuk, bagikan ulasanmu.`,
      sound: "default",
      data: {
        source: "nongkrongyuk_spot_reminder",
        type,
        userId,
        cafeId,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
      seconds,
    },
  });

  store[key] = notificationId;
  await saveReminderStore(store);

  return notificationId;
}

export async function scheduleVisitReminder(
  userId: string,
  cafeId: number,
  cafeName: string
) {
  await cancelReminder(userId, cafeId, "review");
  return scheduleReminder(userId, cafeId, cafeName, "visit");
}

export async function scheduleReviewReminder(
  userId: string,
  cafeId: number,
  cafeName: string
) {
  await cancelReminder(userId, cafeId, "visit");
  return scheduleReminder(userId, cafeId, cafeName, "review");
}

export async function cancelVisitReminder(
  userId: string,
  cafeId: number
) {
  await cancelReminder(userId, cafeId, "visit");
}

export async function cancelReviewReminder(
  userId: string,
  cafeId: number
) {
  await cancelReminder(userId, cafeId, "review");
}

export async function cancelCafeReminders(
  userId: string,
  cafeId: number
) {
  await Promise.all([
    cancelVisitReminder(userId, cafeId),
    cancelReviewReminder(userId, cafeId),
  ]);
}

// Dipakai saat pengguna mematikan notifikasi dari halaman Profil.
export async function cancelAllSpotReminders() {
  const scheduled = await Notifications.getAllScheduledNotificationsAsync();

  await Promise.all(
    scheduled
      .filter(
        (item) =>
          item.content.data?.source === "nongkrongyuk_spot_reminder"
      )
      .map((item) =>
        Notifications.cancelScheduledNotificationAsync(item.identifier)
      )
  );

  await SecureStore.deleteItemAsync(REMINDER_STORE_KEY);
}
