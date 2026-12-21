import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
  useRouter,
  useSegments,
} from "expo-router";
import * as Notifications from "expo-notifications";
import * as SplashScreen from "expo-splash-screen";
import { useEffect, useRef } from "react";
import { ActivityIndicator, useColorScheme, View } from "react-native";
import { AnimatedSplashOverlay } from "@/components/animated-icon";
import { AuthProvider, useAuth } from "@/context/AuthContext";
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
  const handledNotificationIds = useRef<Set<string>>(new Set());

  useEffect(() => {
  async function generatePushToken() {
    try {
      console.log("Memulai generate Expo Push Token...");

      const token = await registerPush();

      if (token) {
        console.log("EXPO PUSH TOKEN:", token);
      } else {
        console.log("Izin notifikasi belum diberikan.");
      }
    } catch (error) {
      console.error("Gagal mendapatkan Push Token:", error);
    }
  }

  generatePushToken();
}, []);

  useEffect(() => {
    // Tunggu sampai pengecekan sesi di SecureStore selesai
    if (isLoading) return;

    SplashScreen.hideAsync();

    const inAuthGroup = segments[0] === "(auth)";

    if (!user && !inAuthGroup) {
      // Belum login tapi mencoba akses halaman utama -> lempar ke login
      router.replace("/(auth)/login");
    } else if (user && inAuthGroup) {
      // Sudah login tapi berada di halaman login/register -> arahkan ke home
      router.replace("/");
    }
  }, [user, isLoading, segments]);

  // Menangani klik notifikasi, termasuk saat aplikasi dibuka dari kondisi tertutup.
  useEffect(() => {
    if (isLoading || !user) return;

    const openCafeFromNotification = async (
      response: Notifications.NotificationResponse
    ) => {
      const notificationId = response.notification.request.identifier;

      if (handledNotificationIds.current.has(notificationId)) return;

      const data = response.notification.request.content.data as {
        source?: string;
        type?: string;
        userId?: string;
        cafeId?: number | string;
      };

      if (
        data.source !== "nongkrongyuk_spot_reminder" ||
        (data.type !== "visit" && data.type !== "review")
      ) {
        return;
      }

      const cafeId = Number(data.cafeId);

      if (!Number.isFinite(cafeId) || cafeId <= 0) return;

      // Pengingat hanya boleh membuka kafe milik sesi pengguna yang sedang aktif.
      if (data.userId && data.userId !== user.id) return;

      handledNotificationIds.current.add(notificationId);

      router.push({
        pathname: "/detail",
        params: {
          id: String(cafeId),
          reminderType: data.type,
        },
      });

      await Notifications.clearLastNotificationResponseAsync();
    };

    const subscription =
      Notifications.addNotificationResponseReceivedListener((response) => {
        void openCafeFromNotification(response);
      });

    // Dipanggil jika aplikasi baru dibuka setelah pengguna mengetuk notifikasi.
    void Notifications.getLastNotificationResponseAsync().then((response) => {
      if (response) {
        void openCafeFromNotification(response);
      }
    });

    return () => subscription.remove();
  }, [user, isLoading, router]);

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
    <ThemeProvider value={colorScheme === "dark" ? DarkTheme : DefaultTheme}>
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
        <Stack.Screen name="(auth)/login" options={{ headerShown: false }} />

        <Stack.Screen name="(auth)/register" options={{ headerShown: false }} />

        <Stack.Screen
          name="index"
          options={{
            headerShown: false,
          }}
        />

        <Stack.Screen
          name="explore"
          options={{
            headerShown: false,
          }}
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
          options={{
            headerShown: false,
          }}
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
