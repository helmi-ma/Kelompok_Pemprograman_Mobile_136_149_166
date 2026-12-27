import { useCallback, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { useFocusEffect, router } from "expo-router";
import { supabase } from "@/lib/supabase";
export default function RolePanel({ uid }: { uid: string }) {
  const [role, set] = useState("Memeriksa akses…");
  const [attempt, retry] = useState(0);
  useFocusEffect(
    useCallback(() => {
      let active = true;
      set("Memeriksa akses…");
      void (async () => {
        try {
          const { data, error } = await supabase.rpc("ny_is_admin");
          if (error) throw error;
          if (active) set(data === true ? "Admin" : "User");
        } catch {
          if (active) set("Coba lagi");
        }
      })();
      return () => {
        active = false;
      };
    }, [uid, attempt]),
  );
  return (
    <View style={{ marginVertical: 16 }}>
      <Text style={{ color: "#164d40", fontWeight: "700" }}>
        Peran akun · {role}
      </Text>
      {role !== "User" && !role.startsWith("Memeriksa") && (
        <TouchableOpacity
          style={{
            marginTop: 10,
            padding: 14,
            borderRadius: 12,
            backgroundColor: "#246A59",
          }}
          onPress={() =>
            role === "Admin" ? router.navigate("/admin") : retry((n) => n + 1)
          }
        >
          <Text style={{ color: "white", textAlign: "center" }}>
            {role === "Admin" ? "Buka dashboard Admin" : "Periksa kembali"}
          </Text>
        </TouchableOpacity>
      )}
    </View>
  );
}
