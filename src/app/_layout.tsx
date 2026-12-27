
import * as Notifications from "expo-notifications";
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRouter,
  useSegments,
} from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Platform,
  useColorScheme,
  View,
} from "react-native";

import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import { registerPush } from "@/services/notificationService";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export const unstable_settings = {
  anchor: "(auth)/login",
};

SplashScreen.preventAutoHideAsync();

function RootLayoutNav() {
  const colorScheme = useColorScheme();
  const { user, isLoading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const lastNotificationResponse =
    Notifications.useLastNotificationResponse();

  const handledNotificationIds = useRef<Set<string>>(new Set());

  // Mendaftarkan Expo Push Token setelah pengguna login.
  useEffect(() => {
    if (isLoading || !user) return;

    let active = true;

    async function registerAndSaveToken() {
      try {
        console.log("Memulai pendaftaran Push Token...");

        const token = await registerPush();

        if (!active || !token) {
          console.log("Push Token tidak tersedia.");
          return;
        }

        // Web tidak didaftarkan karena tabel hanya menerima iOS dan Android.
        if (Platform.OS !== "ios" && Platform.OS !== "android") {
          return;
        }

        const { error } = await supabase.rpc(
          "ny_register_push_token",
          {
            p_expo_push_token: token,
            p_platform: Platform.OS,
          }
        );

        if (error) throw error;

        console.log("Push Token berhasil disimpan ke Supabase.");
      } catch (error) {
        console.error("Gagal menyimpan Push Token:", error);
      }
    }

    void registerAndSaveToken();

    return () => {
      active = false;
    };
  }, [user?.id, isLoading]);

  // Mengatur navigasi berdasarkan status login.
  useEffect(() => {
    if (isLoading) return;

    void SplashScreen.hideAsync();

    const inAuthGroup = segments[0] === "(auth)";

    if (!user && !inAuthGroup) {
      router.replace("/(auth)/login");
    } else if (user && inAuthGroup) {
      router.replace("/");
    }
  }, [user, isLoading, segments, router]);

  // Mencatat notifikasi yang diterima saat aplikasi terbuka.
  useEffect(() => {
    const subscription =
      Notifications.addNotificationResponseReceivedListener(
        (response) => {
          console.log("NOTIFIKASI DIKETUK BERHASIL!");
          console.log(
            JSON.stringify(
              response.notification.request.content,
              null,
              2
            )
          );
        }
      );

    return () => {
      subscription.remove();
    };
  }, []);

  // Menangani ketika pengguna mengetuk notifikasi.
  useEffect(() => {
    if (isLoading || !user || !lastNotificationResponse) {
      return;
    }

    const activeUser = user;
    const responseToHandle = lastNotificationResponse;

    console.log("Respons notifikasi tersedia.");

    if (
      responseToHandle.actionIdentifier !==
      Notifications.DEFAULT_ACTION_IDENTIFIER
    ) {
      console.log("Action notifikasi bukan default.");
      return;
    }

    async function handleNotificationTap() {
      const notificationId =
        responseToHandle.notification.request.identifier;

      console.log("=== NOTIFIKASI DIKETUK ===");
      console.log("Notification ID:", notificationId);

      if (handledNotificationIds.current.has(notificationId)) {
        console.log("Notifikasi sudah pernah diproses.");
        return;
      }

      const data =
        responseToHandle.notification.request.content.data as {
          source?: string;
          type?: string;
          userId?: string;
          user_id?: string;
          cafeId?: number | string;
          cafe_id?: number | string;
        };

      console.log("Payload:", JSON.stringify(data, null, 2));
      console.log("Source:", data.source);
      console.log("Type:", data.type);
      console.log("Cafe ID:", data.cafeId ?? data.cafe_id);
      console.log("User login:", activeUser.id);

      // Validasi sumber notifikasi.
      const allowedSources = [
        "nongkrongyuk_spot_reminder",
        "nongkrongyuk_push",
      ];

      if (
        !data.source ||
        !allowedSources.includes(data.source)
      ) {
        console.log("Sumber notifikasi tidak dikenali.");
        return;
      }

      // Validasi jenis notifikasi.
      const allowedTypes = [
        "visit",
        "review",
        "new_review",
        "cafe",
        "broadcast",
      ];

      if (!data.type || !allowedTypes.includes(data.type)) {
        console.log("Jenis notifikasi tidak dikenali.");
        return;
      }

      // Validasi pengguna jika user ID disertakan.
      const targetUserId = data.userId ?? data.user_id;

      if (targetUserId && targetUserId !== activeUser.id) {
        console.log("Notifikasi bukan milik pengguna aktif.");
        return;
      }

      // Broadcast membuka halaman utama.
      if (data.type === "broadcast") {
        handledNotificationIds.current.add(notificationId);

        try {
          router.push("/");
          await Notifications.clearLastNotificationResponseAsync();

          console.log("Beranda dibuka dari notifikasi broadcast.");
        } catch (error) {
          handledNotificationIds.current.delete(notificationId);
          console.error("Gagal membuka beranda:", error);
        }

        return;
      }

      // Notifikasi selain broadcast membutuhkan ID kafe.
      const cafeId = Number(data.cafeId ?? data.cafe_id);

      if (!Number.isSafeInteger(cafeId) || cafeId <= 0) {
        console.log("Cafe ID tidak valid:", cafeId);
        return;
      }

      handledNotificationIds.current.add(notificationId);

      try {
        console.log("Membuka detail cafe:", cafeId);

        router.push({
          pathname: "/detail",
          params: {
            id: String(cafeId),
            reminderType: data.type,
          },
        });

        await Notifications.clearLastNotificationResponseAsync();

        console.log("Navigasi ke detail cafe berhasil dijalankan.");
      } catch (error) {
        handledNotificationIds.current.delete(notificationId);

        console.error(
          "Gagal membuka halaman detail:",
          error
        );
      }
    }

    void handleNotificationTap();
  }, [lastNotificationResponse, user, isLoading, router]);

  if (isLoading) {
    return (
      <View
        style={{
          flex: 1,
          justifyContent: "center",
          alignItems: "center",
          backgroundColor: "#F4F7F6",
        }}
      >
        <ActivityIndicator size="large" color="#246A59" />
      </View>
    );
  }

  return (
    <ThemeProvider
      value={colorScheme === "dark" ? DarkTheme : DefaultTheme}
    >
      <AnimatedSplashOverlay />

      <Stack
        screenOptions={{
          headerStyle: {
            backgroundColor: "#246A59",
          },
          headerTintColor: "#FFFFFF",
          headerTitleStyle: {
            fontWeight: "bold",
          },
        }}
      >
        <Stack.Screen
          name="(auth)/login"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="(auth)/register"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="admin"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="index"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="explore"
          options={{ headerShown: false }}
        />

        <Stack.Screen
          name="detail"
          options={{
            headerShown: true,
            title: "Detail Cafe",
            animation: "slide_from_right",
          }}
        />

        <Stack.Screen
          name="camera"
          options={{
            headerShown: false,
            animation: "slide_from_right",
            gestureEnabled: false,
          }}
        />

        <Stack.Screen
          name="my-spots"
          options={{ headerShown: false }}
        />
      </Stack>
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AuthProvider>
      <RootLayoutNav />
    </AuthProvider>
  );
}
