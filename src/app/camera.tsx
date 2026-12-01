
import { useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export default function CameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();

  const [photo, setPhoto] = useState<string | null>(null);
  const [facing, setFacing] = useState<"back" | "front">("back");
  const [flash, setFlash] = useState<"off" | "on">("off");
  const [takingPicture, setTakingPicture] = useState(false);

  const params = useLocalSearchParams<{
    id: string;
    nama: string;
    kategori: string;
    rating: string;
    harga: string;
    jamBuka: string;
    lokasi: string;
    gambar: string;
  }>();

  const takePicture = async () => {
    if (!cameraRef.current || takingPicture) return;

    try {
      setTakingPicture(true);

      const result = await cameraRef.current.takePictureAsync({
        quality: 0.8,
      });

      if (result?.uri) {
        setPhoto(result.uri);
      }
    } catch (error) {
      Alert.alert("Gagal", "Tidak dapat mengambil foto.");
    } finally {
      setTakingPicture(false);
    }
  };

  const handleUsePhoto = () => {
    if (!photo) return;

    router.replace({
      pathname: "/detail",
      params: {
        ...params,
        capturedPhoto: photo,
      },
    });
  };

  if (!permission) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#246A59" />
        <Text>Memeriksa izin kamera...</Text>
      </View>
    );
  }

  if (!permission.granted) {
    return (
      <View style={styles.center}>
        <Text style={styles.permissionTitle}>
          Izin Kamera Diperlukan
        </Text>

        <Text style={styles.permissionText}>
          Aplikasi membutuhkan akses kamera untuk mengambil foto cafe.
        </Text>

        <TouchableOpacity
          style={styles.primaryButton}
          onPress={requestPermission}
        >
          <Text style={styles.buttonText}>Izinkan Kamera</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.cancelText}>Kembali</Text>
        </TouchableOpacity>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {photo ? (
        <>
          <Image
            source={{ uri: photo }}
            style={styles.preview}
            resizeMode="contain"
          />

          <View
            style={[
              styles.previewControls,
              { paddingBottom: insets.bottom + 20 },
            ]}
          >
            <Text style={styles.previewTitle}>Preview Foto</Text>

            <Text style={styles.previewDescription}>
              Apakah foto ini ingin digunakan?
            </Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={handleUsePhoto}
            >
              <Text style={styles.buttonText}>Gunakan Foto</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.secondaryButton}
              onPress={() => setPhoto(null)}
            >
              <Text style={styles.buttonText}>Ambil Ulang</Text>
            </TouchableOpacity>

            <TouchableOpacity
              onPress={() => router.back()}
              style={styles.cancelButton}
            >
              <Text style={styles.cancelText}>Batal</Text>
            </TouchableOpacity>
          </View>
        </>
      ) : (
        <>
          <CameraView
            ref={cameraRef}
            style={styles.camera}
            facing={facing}
            flash={flash}
          />

          <View
            style={[
              styles.topControls,
              { paddingTop: insets.top + 12 },
            ]}
          >
            <TouchableOpacity
              style={styles.topButton}
              onPress={() => router.back()}
            >
              <Text style={styles.buttonText}>✕ Tutup</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.topButton}
              onPress={() =>
                setFlash((current) =>
                  current === "off" ? "on" : "off"
                )
              }
            >
              <Text style={styles.buttonText}>
                {flash === "off" ? "⚡ Flash Off" : "⚡ Flash On"}
              </Text>
            </TouchableOpacity>
          </View>

          <View
            style={[
              styles.bottomControls,
              { paddingBottom: insets.bottom + 24 },
            ]}
          >
            <TouchableOpacity
              style={styles.switchButton}
              onPress={() =>
                setFacing((current) =>
                  current === "back" ? "front" : "back"
                )
              }
            >
              <Text style={styles.buttonText}>↻</Text>
              <Text style={styles.smallText}>Balik Kamera</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.captureButton}
              onPress={takePicture}
              disabled={takingPicture}
            >
              {takingPicture ? (
                <ActivityIndicator color="#246A59" />
              ) : (
                <View style={styles.captureInner} />
              )}
            </TouchableOpacity>

            <View style={styles.switchButton}>
              <Text style={styles.smallText}>Ambil Foto</Text>
            </View>
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#000000",
  },
  camera: {
    flex: 1,
  },
  center: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  permissionTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#0F172A",
    marginBottom: 12,
  },
  permissionText: {
    color: "#64748B",
    textAlign: "center",
    marginBottom: 24,
  },
  topControls: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  topButton: {
    backgroundColor: "rgba(0,0,0,0.6)",
    padding: 12,
    borderRadius: 10,
  },
  bottomControls: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: "rgba(0,0,0,0.45)",
    flexDirection: "row",
    justifyContent: "space-around",
    alignItems: "center",
    paddingTop: 24,
  },
  captureButton: {
    width: 76,
    height: 76,
    borderRadius: 50,
    backgroundColor: "#FFFFFF",
    justifyContent: "center",
    alignItems: "center",
    borderWidth: 4,
    borderColor: "#94A3B8",
  },
  captureInner: {
    width: 58,
    height: 58,
    borderRadius: 50,
    backgroundColor: "#FFFFFF",
    borderWidth: 3,
    borderColor: "#246A59",
  },
  switchButton: {
    width: 90,
    alignItems: "center",
    justifyContent: "center",
    gap: 5,
  },
  smallText: {
    color: "#FFFFFF",
    fontSize: 12,
  },
  preview: {
    flex: 1,
    width: "100%",
  },
  previewControls: {
    backgroundColor: "#FFFFFF",
    padding: 24,
    gap: 12,
  },
  previewTitle: {
    fontSize: 23,
    fontWeight: "bold",
    color: "#0F172A",
    textAlign: "center",
  },
  previewDescription: {
    textAlign: "center",
    color: "#64748B",
    marginBottom: 8,
  },
  primaryButton: {
    backgroundColor: "#246A59",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 10,
  },
  secondaryButton: {
    backgroundColor: "#475569",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "bold",
    fontSize: 15,
  },
  cancelButton: {
    padding: 12,
    alignItems: "center",
  },
  cancelText: {
    color: "#64748B",
    fontWeight: "600",
    marginTop: 12,
  },
});
