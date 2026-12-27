import { useState } from "react";
import {
  Alert,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "@/lib/supabase";

export default function BroadcastPanel() {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  function confirmSend() {
    if (!title.trim() || !message.trim()) {
      Alert.alert(
        "Data belum lengkap",
        "Judul dan isi notifikasi wajib diisi."
      );
      return;
    }

    if (sending) return;

    Alert.alert(
      "Konfirmasi Broadcast",
      "Kirim notifikasi kepada seluruh perangkat pengguna yang terdaftar?",
      [
        {
          text: "Batal",
          style: "cancel",
        },
        {
          text: "Kirim",
          onPress: () => {
            void sendBroadcast();
          },
        },
      ]
    );
  }

  async function sendBroadcast() {
    if (sending) return;

    setSending(true);

    try {
      const { data, error } =
        await supabase.functions.invoke("send-broadcast", {
          body: {
            title: title.trim(),
            message: message.trim(),
          },
        });

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      Alert.alert(
        "Hasil Pengiriman",
        [
          `Total perangkat: ${data.totalDevices ?? 0}`,
          `Berhasil diproses: ${data.sent ?? 0}`,
          `Gagal: ${data.failed ?? 0}`,
          `Token tidak valid dihapus: ${data.invalidTokensRemoved ?? 0}`,
        ].join("\n")
      );

      setTitle("");
      setMessage("");
    } catch (error) {
      Alert.alert(
        "Gagal Mengirim",
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat mengirim notifikasi."
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>
        Broadcast Notifikasi
      </Text>

      <Text style={styles.description}>
        Kirim pengumuman kepada seluruh pengguna NongkrongYuk
        yang telah mendaftarkan perangkatnya.
      </Text>

      <Text style={styles.label}>
        Judul Notifikasi
      </Text>

      <TextInput
        style={styles.input}
        placeholder="Contoh: Informasi NongkrongYuk"
        value={title}
        onChangeText={setTitle}
        maxLength={80}
        editable={!sending}
      />

      <Text style={styles.label}>
        Isi Pesan
      </Text>

      <TextInput
        style={[styles.input, styles.messageInput]}
        placeholder="Tulis pesan untuk seluruh pengguna..."
        value={message}
        onChangeText={setMessage}
        multiline
        textAlignVertical="top"
        maxLength={500}
        editable={!sending}
      />

      <Text style={styles.counter}>
        {message.length}/500 karakter
      </Text>

      <TouchableOpacity
        accessibilityRole="button"
        disabled={sending}
        onPress={confirmSend}
        style={[
          styles.button,
          sending && styles.buttonDisabled,
        ]}
      >
        <Text style={styles.buttonText}>
          {sending
            ? "Mengirim Notifikasi..."
            : "Kirim ke Semua User"}
        </Text>
      </TouchableOpacity>

      <Text style={styles.note}>
        Catatan: Pengguna harus mengizinkan notifikasi
        dan memiliki Expo Push Token yang tersimpan.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    backgroundColor: "#FFFFFF",
    padding: 18,
    borderRadius: 18,
    gap: 10,
  },
  heading: {
    fontSize: 20,
    fontWeight: "800",
    color: "#153A30",
  },
  description: {
    color: "#65736E",
    lineHeight: 21,
  },
  label: {
    fontWeight: "700",
    color: "#174939",
    marginTop: 5,
  },
  input: {
    borderRadius: 10,
    borderColor: "#BBD1C9",
    borderWidth: 1,
    padding: 12,
    color: "#153A30",
    backgroundColor: "#FFFFFF",
  },
  messageInput: {
    minHeight: 110,
  },
  counter: {
    textAlign: "right",
    color: "#65736E",
    fontSize: 12,
  },
  button: {
    backgroundColor: "#246A59",
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 5,
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "800",
  },
  note: {
    color: "#65736E",
    fontSize: 12,
    lineHeight: 18,
  },
});
