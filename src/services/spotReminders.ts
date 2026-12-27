import * as Notifications from "expo-notifications";
import * as SecureStore from "expo-secure-store";
import { getNotificationPreference } from "@/services/notificationPreferences";
import { Platform } from "react-native";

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

  if (preference === false) return false;

  if (Platform.OS === "android") {
    await Notifications.setNotificationChannelAsync("default", {
      name: "Notifikasi Nongkrongyuk",
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 250, 250, 250],
      sound: "default",
    });
  }

  const { status: existingStatus } =
    await Notifications.getPermissionsAsync();

  let finalStatus = existingStatus;

  if (existingStatus !== "granted") {
    const { status } = await Notifications.requestPermissionsAsync();
    finalStatus = status;
  }

  const enabled = finalStatus === "granted";

  await SecureStore.setItemAsync(
    "notification_enabled",
    String(enabled)
  );

  return enabled;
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
    cancelCustomVisit(userId, cafeId),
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

  await Promise.all([
    SecureStore.deleteItemAsync(REMINDER_STORE_KEY),
    SecureStore.deleteItemAsync(CUSTOM_VISIT_STORE_KEY),
  ]);
}


type CustomVisitSchedule = {
  notificationId: string;
  scheduledAt: string;
};

type CustomVisitStore = Record<string, CustomVisitSchedule>;

const CUSTOM_VISIT_STORE_KEY = "nongkrongyuk_custom_visit_schedules";

function getCustomVisitKey(userId: string, cafeId: number) {
  return `${userId}:${cafeId}`;
}

async function readCustomVisitStore(): Promise<CustomVisitStore> {
  try {
    const raw = await SecureStore.getItemAsync(CUSTOM_VISIT_STORE_KEY);
    return raw ? (JSON.parse(raw) as CustomVisitStore) : {};
  } catch {
    return {};
  }
}

async function saveCustomVisitStore(store: CustomVisitStore) {
  await SecureStore.setItemAsync(
    CUSTOM_VISIT_STORE_KEY,
    JSON.stringify(store)
  );
}

// Membuat atau mengganti jadwal kunjungan khusus.
export async function scheduleCustomVisit(
  userId: string,
  cafeId: number,
  cafeName: string,
  scheduledAt: Date
) {
  if (!userId || !Number.isSafeInteger(cafeId) || cafeId <= 0) {
    throw new Error("Data pengguna atau kafe tidak valid.");
  }

  if (!(scheduledAt instanceof Date) || Number.isNaN(scheduledAt.getTime())) {
    throw new Error("Tanggal dan waktu tidak valid.");
  }

  if (scheduledAt.getTime() <= Date.now()) {
    throw new Error("Pilih tanggal dan waktu di masa depan.");
  }

  if (!(await notificationsAreEnabled())) {
    throw new Error("Izin notifikasi belum aktif.");
  }

  const store = await readCustomVisitStore();
  const key = getCustomVisitKey(userId, cafeId);

  // Batalkan jadwal khusus sebelumnya jika ada.
  const previousSchedule = store[key];

  if (previousSchedule?.notificationId) {
    await Notifications.cancelScheduledNotificationAsync(
      previousSchedule.notificationId
    );
  }

  const notificationId = await Notifications.scheduleNotificationAsync({
    content: {
      title: "Waktunya Nongkrong! ☕",
      body: `Jadwal kunjunganmu ke ${cafeName} sudah tiba. Selamat menikmati!`,
      sound: "default",
      data: {
        source: "nongkrongyuk_spot_reminder",
        type: "visit",
        scheduleType: "custom",
        userId,
        cafeId,
      },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: scheduledAt,
    },
  });

  store[key] = {
    notificationId,
    scheduledAt: scheduledAt.toISOString(),
  };

  await saveCustomVisitStore(store);

  return notificationId;
}

// Mengambil jadwal khusus suatu kafe.
export async function getCustomVisitSchedule(
  userId: string,
  cafeId: number
): Promise<string | null> {
  const store = await readCustomVisitStore();
  const key = getCustomVisitKey(userId, cafeId);
  const schedule = store[key];

  if (!schedule) return null;

  return schedule.scheduledAt;
}

// Membatalkan jadwal khusus suatu kafe.
export async function cancelCustomVisit(
  userId: string,
  cafeId: number
) {
  const store = await readCustomVisitStore();
  const key = getCustomVisitKey(userId, cafeId);
  const schedule = store[key];

  if (schedule?.notificationId) {
    await Notifications.cancelScheduledNotificationAsync(
      schedule.notificationId
    );
  }

  delete store[key];
  await saveCustomVisitStore(store);
}
