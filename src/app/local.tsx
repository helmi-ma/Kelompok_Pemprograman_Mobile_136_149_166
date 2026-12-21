import { Stack } from "expo-router";
import PushPanel from "@/components/PushPanel";
import React, { useState } from "react";
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ScrollView,
} from "react-native";
import * as Notifications from "expo-notifications";

// Meminta izin notifikasi
async function requestNotificationPermission() {
  if (process.env.EXPO_OS === "android") {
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

  if (finalStatus !== "granted") {
    Alert.alert(
      "Izin Diperlukan",
      "Izinkan Nongkrongyuk mengirim notifikasi."
    );
    return false;
  }

  return true;
}

// Membuat notifikasi lokal
async function scheduleLocalNotification(
  title: string,
  body: string,
  trigger: Notifications.NotificationTriggerInput
) {
  const permissionGranted = await requestNotificationPermission();

  if (!permissionGranted) return null;

  const notificationId =
    await Notifications.scheduleNotificationAsync({
      content: {
        title,
        body,
        sound: "default",
        data: {
          screen: "/local",
        },
      },
      trigger,
    });

  return notificationId;
}

export default function LocalNotificationScreen() {
  const [showPush, setShowPush] = useState(false);
  const [reviewId, setReviewId] = useState<string | null>(null);
  const [spotId, setSpotId] = useState<string | null>(null);
  const [dailyId, setDailyId] = useState<string | null>(null);

  // 1. Notifikasi instan
  const sendInstantNotification = async () => {
    const permissionGranted = await requestNotificationPermission();

    if (!permissionGranted) return;

    await Notifications.scheduleNotificationAsync({
      content: {
        title: "Selamat Datang di Nongkrongyuk! ☕",
        body: "Temukan tempat nongkrong favoritmu hari ini!",
        sound: "default",
      },
      trigger: null,
    });

    Alert.alert("Berhasil", "Notifikasi berhasil dikirim!");
  };

  // 2. Pengingat memberikan ulasan kafe
  const scheduleReviewReminder = async () => {
    if (reviewId) {
      Alert.alert("Informasi", "Pengingat ulasan sudah dijadwalkan.");
      return;
    }

    const id = await scheduleLocalNotification(
      "Jangan Lupa Berikan Ulasan! ⭐",
      "Bagaimana pengalamanmu di kafe tadi? Yuk, berikan ulasan di Nongkrongyuk!",
      {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 10,
      }
    );

    if (id) {
      setReviewId(id);
      Alert.alert(
        "Berhasil",
        "Pengingat ulasan akan muncul dalam 10 detik."
      );
    }
  };

  // 3. Pengingat mengunjungi tempat tersimpan
  const scheduleSpotReminder = async () => {
    if (spotId) {
      Alert.alert("Informasi", "Pengingat tempat tersimpan sudah dijadwalkan.");
      return;
    }

    const id = await scheduleLocalNotification(
      "Tempat Favorit Menunggumu! 📍",
      "Yuk, kunjungi salah satu tempat nongkrong yang sudah kamu simpan!",
      {
        type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
        seconds: 20,
      }
    );

    if (id) {
      setSpotId(id);
      Alert.alert(
        "Berhasil",
        "Pengingat tempat tersimpan akan muncul dalam 20 detik."
      );
    }
  };

  // 4. Pengingat harian pukul 12.00
  const scheduleDailyReminder = async () => {
    if (dailyId) {
      Alert.alert("Informasi", "Pengingat harian sudah dijadwalkan.");
      return;
    }

    const id = await scheduleLocalNotification(
      "Waktunya Cari Tempat Nongkrong! ☕",
      "Sudah waktunya mencari tempat nongkrong baru hari ini!",
      {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour: 12,
        minute: 0,
      }
    );

    if (id) {
      setDailyId(id);
      Alert.alert(
        "Berhasil",
        "Pengingat harian pukul 12.00 berhasil dijadwalkan."
      );
    }
  };

  // 5. Membatalkan notifikasi tertentu
  const cancelReminder = async (
    id: string | null,
    setId: (id: string | null) => void
  ) => {
    if (!id) {
      Alert.alert("Informasi", "Tidak ada pengingat yang dijadwalkan.");
      return;
    }

    await Notifications.cancelScheduledNotificationAsync(id);
    setId(null);

    Alert.alert("Berhasil", "Pengingat berhasil dibatalkan.");
  };

  return (
    <ScrollView style={styles.container}>
      <Stack.Screen options={{ title: "Notifikasi", headerBackTitle: "Beranda" }} />
      <View style={styles.header}>
        <Text style={styles.title}>Notifikasi Nongkrongyuk</Text>
        <Text style={styles.subtitle}>
          Atur pengingat dan jangan lewatkan pengalaman nongkrongmu!
        </Text>
      </View>

      <View style={styles.card}>
        <TouchableOpacity
          accessibilityRole="button"
          accessibilityState={{ expanded: showPush }}
          onPress={() => setShowPush(open => !open)}
          style={{ flexDirection: "row", alignItems: "center", minHeight: 44 }}>
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>Notifikasi Push</Text>
            <Text style={[styles.description, { marginBottom: 0 }]}>Lihat dan salin Expo Push Token</Text>
          </View>
          <Text style={styles.cardTitle}>{showPush ? "▴" : "▾"}</Text>
        </TouchableOpacity>
        {showPush && <PushPanel />}
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Notifikasi Instan 🔔</Text>
        <Text style={styles.description}>
          Kirim notifikasi langsung ke perangkatmu.
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={sendInstantNotification}
        >
          <Text style={styles.buttonText}>Kirim Notifikasi Sekarang</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pengingat Ulasan ⭐</Text>
        <Text style={styles.description}>
          Ingatkan pengguna untuk memberikan ulasan setelah mengunjungi kafe.
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={scheduleReviewReminder}
        >
          <Text style={styles.buttonText}>Jadwalkan Pengingat</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => cancelReminder(reviewId, setReviewId)}
        >
          <Text style={styles.cancelText}>Batalkan Pengingat Ulasan</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Tempat Tersimpan 📍</Text>
        <Text style={styles.description}>
          Ingatkan pengguna untuk mengunjungi tempat nongkrong favorit.
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={scheduleSpotReminder}
        >
          <Text style={styles.buttonText}>Jadwalkan Pengingat</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => cancelReminder(spotId, setSpotId)}
        >
          <Text style={styles.cancelText}>Batalkan Pengingat Tempat</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.card}>
        <Text style={styles.cardTitle}>Pengingat Harian 📅</Text>
        <Text style={styles.description}>
          Dapatkan pengingat setiap hari pukul 12.00 siang.
        </Text>

        <TouchableOpacity
          style={styles.button}
          onPress={scheduleDailyReminder}
        >
          <Text style={styles.buttonText}>Aktifkan Pengingat Harian</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.cancelButton}
          onPress={() => cancelReminder(dailyId, setDailyId)}
        >
          <Text style={styles.cancelText}>Batalkan Pengingat Harian</Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F7F6",
  },
  header: {
    padding: 24,
    paddingTop: 30,
  },
  title: {
    fontSize: 23,
    fontWeight: "bold",
    color: "#246A59",
  },
  subtitle: {
    fontSize: 14,
    color: "#666666",
    marginTop: 8,
    lineHeight: 21,
  },
  card: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 16,
    marginBottom: 16,
    padding: 18,
    borderRadius: 14,
    elevation: 2,
  },
  cardTitle: {
    fontSize: 17,
    fontWeight: "bold",
    color: "#246A59",
  },
  description: {
    fontSize: 14,
    color: "#666666",
    marginTop: 8,
    marginBottom: 16,
    lineHeight: 21,
  },
  button: {
    backgroundColor: "#246A59",
    padding: 13,
    borderRadius: 9,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "bold",
    fontSize: 14,
  },
  cancelButton: {
    borderWidth: 1,
    borderColor: "#D9534F",
    padding: 12,
    borderRadius: 9,
    alignItems: "center",
    marginTop: 10,
  },
  cancelText: {
    color: "#D9534F",
    fontWeight: "600",
    fontSize: 14,
  },
});
