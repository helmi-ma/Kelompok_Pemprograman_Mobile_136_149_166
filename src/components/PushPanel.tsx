import { useEffect, useState } from "react";
import { Alert, Linking, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import * as Clipboard from "expo-clipboard";
import * as Notifications from "expo-notifications";
import { registerPush } from "@/services/notificationService";

export default function PushPanel() {
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [busy, setBusy] = useState(true);
  const [attempt, refresh] = useState(0);
  const [last, setLast] = useState("");

  useEffect(() => {
    let active = true;
    setBusy(true);
    setError("");
    setBlocked(false);
    setToken("");
    registerPush().then(value => {
      if (!active) return;
      if (value) setToken(value);
      else setBlocked(true);
    }).catch(e => {
      if (active) setError(e instanceof Error ? e.message : "Periksa koneksi internet dan coba lagi.");
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [attempt]);

 
useEffect(() => {
  const sub = Notifications.addNotificationReceivedListener(
    ({ request }) => {
      const content = request.content;

      // Ambil payload dari notifikasi.
      const payload = content.data;

      console.log("NOTIFIKASI DITERIMA:", content);
      console.log("PAYLOAD NOTIFIKASI:", payload);

      // Tampilkan informasi notifikasi dan payload.
      setLast(
        [
          `Judul: ${content.title || "-"}`,
          `Pesan: ${content.body || "-"}`,
          `Payload: ${JSON.stringify(payload, null, 2)}`,
        ].join("\n")
      );
    }
  );

  return () => sub.remove();
}, []);

  async function copy() {
    try {
      await Clipboard.setStringAsync(token);
      Alert.alert("Token disalin", "Tempel token di Expo Push Tool.");
    } catch {
      Alert.alert("Gagal menyalin", "Tekan lama teks token untuk menyalinnya secara manual.");
    }
  }

  return (
    <View style={s.page}>
      <View style={s.card}>
        <Text style={s.title}>Expo Push Token</Text>
        <Text style={s.body}>{busy ? "Meminta token perangkat…" : blocked ?
          "Izinkan notifikasi di pengaturan perangkat, lalu kembali dan tekan Coba lagi." :
          error || "Token siap digunakan. Simpan untuk pengujian pribadi."}</Text>
        {!!token && <Text selectable style={s.code}>{token}</Text>}
        {!!token && <TouchableOpacity style={s.button} onPress={copy}>
          <Text style={s.white}>Salin token</Text>
        </TouchableOpacity>}
        {blocked && <TouchableOpacity style={s.button} onPress={() => void Linking.openSettings()}>
          <Text style={s.white}>Buka pengaturan</Text>
        </TouchableOpacity>}
        {!busy && <TouchableOpacity onPress={() => refresh(n => n + 1)}>
          <Text style={s.link}>{token ? "Muat ulang token" : "Coba lagi"}</Text>
        </TouchableOpacity>}
      </View>
      <View style={s.card}>
        <Text style={s.label}>PESAN TERAKHIR</Text>
        <Text style={s.body}>{last || "Biarkan bagian ini terbuka, lalu kirim pesan dari expo.dev/notifications. Pesan push yang masuk akan muncul di sini."}</Text>
      </View>
      <Text style={s.body}>Sakelar di profil mengatur pengingat lokal. Untuk menghentikan semua notifikasi, gunakan pengaturan perangkat.</Text>
    </View>
  );
}

const s = StyleSheet.create({
  page: { gap: 12, paddingTop: 16 },
  card: { gap: 12 },
  label: { color: "#246A59", fontSize: 12, letterSpacing: 1.3, fontWeight: "700" },
  title: { color: "#133E34", fontWeight: "800", fontSize: 16 },
  body: { color: "#455F58", lineHeight: 22, fontSize: 15 },
  code: { fontFamily: "monospace", backgroundColor: "#E8F4EF", color: "#164537", padding: 14, borderRadius: 12 },
  button: { backgroundColor: "#246A59", padding: 15, borderRadius: 14 },
  white: { textAlign: "center", color: "white", fontWeight: "700" },
  link: { textAlign: "center", color: "#246A59", fontWeight: "700", padding: 8 },
});
