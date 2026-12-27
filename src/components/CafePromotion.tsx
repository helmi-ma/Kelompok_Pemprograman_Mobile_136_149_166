import { useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "@/lib/supabase";

type CafePromotionProps = {
  cafeName: string;
  visible: boolean;
  onClose: () => void;
};

export default function CafePromotion({
  cafeName,
  visible,
  onClose,
}: CafePromotionProps) {
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

  function close() {
    if (sending) return;
    setTitle("");
    setMessage("");
    onClose();
  }

  async function sendPromotion() {
    const promotionTitle = title.trim();
    const promotionMessage = message.trim();

    if (!promotionTitle || !promotionMessage) {
      Alert.alert(
        "Data belum lengkap",
        "Judul dan pesan promosi wajib diisi.",
      );
      return;
    }

    if (sending) return;
    setSending(true);

    try {
      const { data, error } = await supabase.functions.invoke(
        "send-broadcast",
        {
          body: {
            title: `${cafeName} - ${promotionTitle}`,
            message: promotionMessage,
          },
        },
      );

      if (error) throw error;
      if (data?.error) throw new Error(data.error);

      Alert.alert(
        "Promosi berhasil dikirim",
        `Notifikasi promosi ${cafeName} telah dikirim kepada seluruh pengguna.`,
      );
      setTitle("");
      setMessage("");
      onClose();
    } catch (error) {
      Alert.alert(
        "Gagal mengirim promosi",
        error instanceof Error
          ? error.message
          : "Terjadi kesalahan saat mengirim promosi.",
      );
    } finally {
      setSending(false);
    }
  }

  return (
    <Modal
      animationType="fade"
      transparent
      visible={visible}
      onRequestClose={close}
    >
      <View style={styles.overlay}>
        <View style={styles.container}>
          <Text style={styles.heading}>Promosi {cafeName}</Text>
          <Text style={styles.description}>
            Notifikasi akan dikirim kepada seluruh pengguna yang terdaftar
            push notification.
          </Text>

          <Text style={styles.label}>Judul Promosi</Text>
          <TextInput
            style={styles.input}
            placeholder="Contoh: Promo Akhir Tahun"
            value={title}
            onChangeText={setTitle}
            maxLength={80}
            editable={!sending}
          />

          <Text style={styles.label}>Pesan Promosi</Text>
          <TextInput
            style={[styles.input, styles.messageInput]}
            placeholder="Tulis pesan promosi..."
            value={message}
            onChangeText={setMessage}
            multiline
            textAlignVertical="top"
            maxLength={500}
            editable={!sending}
          />

          <View style={styles.actions}>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={sending}
              style={[styles.button, sending && styles.buttonDisabled]}
              onPress={() => void sendPromotion()}
            >
              {sending ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Kirim Promosi</Text>
              )}
            </TouchableOpacity>
            <TouchableOpacity
              accessibilityRole="button"
              disabled={sending}
              style={[styles.cancelButton, sending && styles.buttonDisabled]}
              onPress={close}
            >
              <Text style={styles.cancelButtonText}>Batal</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.45)",
    justifyContent: "center",
    padding: 18,
  },
  container: {
    backgroundColor: "#FFFFFF",
    borderRadius: 18,
    padding: 20,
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
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10,
    marginTop: 5,
  },
  button: {
    flexGrow: 1,
    minHeight: 44,
    backgroundColor: "#246A59",
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  buttonDisabled: {
    opacity: 0.5,
  },
  buttonText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  cancelButton: {
    flexGrow: 1,
    minHeight: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#BBD1C9",
    paddingHorizontal: 14,
    paddingVertical: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelButtonText: {
    color: "#174939",
    fontWeight: "700",
  },
});
