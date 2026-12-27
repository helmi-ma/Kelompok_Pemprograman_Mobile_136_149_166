import { useRouter, Stack } from "expo-router";
import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Modal,
  Platform,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import DateTimePicker, {
  DateTimePickerEvent,
} from "@react-native-community/datetimepicker";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "@/lib/supabase";
import {
  scheduleVisitReminder,
  scheduleReviewReminder,
  cancelCafeReminders,
  scheduleCustomVisit,
  getCustomVisitSchedule,
} from "@/services/spotReminders";

interface Cafe {
  id: number;
  nama: string;
  kategori: string;
  rating: number | null;
  harga: string | null;
  jam_buka: string | null;
  lokasi: string | null;
  gambar: string | null;
}

interface Spot {
  id: string;
  user_id: string;
  cafe_id: number;
  name: string;
  category: string;
  location: string | null;
  rating: number;
  created_at: string;
  is_visited: boolean;
  visited_at: string | null;
}

export default function MySpotsScreen() {
  const [spots, setSpots] = useState<Spot[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  const [suggestions, setSuggestions] = useState<Cafe[]>([]);
  const [selectedCafe, setSelectedCafe] = useState<Cafe | null>(null);

  const [isSearching, setIsSearching] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [updatingSpotId, setUpdatingSpotId] = useState<string | null>(null);

  const [scheduleModalVisible, setScheduleModalVisible] = useState(false);
  const [scheduleSpot, setScheduleSpot] = useState<Spot | null>(null);
  const [scheduleDate, setScheduleDate] = useState(
    () => new Date(Date.now() + 60 * 60 * 1000)
  );
  const [scheduleStep, setScheduleStep] = useState<"date" | "time">("date");
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [customSchedules, setCustomSchedules] = useState<Record<number, string>>({});

  // AMBIL DAFTAR FAVORIT PENGGUNA
  const fetchSpots = async () => {
    try {
      const { data, error } = await supabase
        .from("spots")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(50);

      if (error) throw error;

      setSpots(data || []);

      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (user && data?.length) {
        const scheduleEntries = await Promise.all(
          data.map(async (spot: Spot) => [
            spot.cafe_id,
            await getCustomVisitSchedule(user.id, spot.cafe_id),
          ] as const)
        );

        const nextSchedules: Record<number, string> = {};
        scheduleEntries.forEach(([cafeId, scheduledAt]) => {
          if (scheduledAt && new Date(scheduledAt).getTime() > Date.now()) {
            nextSchedules[cafeId] = scheduledAt;
          }
        });
        setCustomSchedules(nextSchedules);
      } else {
        setCustomSchedules({});
      }
    } catch (error: any) {
      Alert.alert("Gagal Memuat Favorit", error.message);
    } finally {
      setIsLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchSpots();
  }, []);

  // AUTOCOMPLETE: CARI KAFE DARI TABEL CAFES
  useEffect(() => {
    let isActive = true;

    const keyword = searchQuery.trim();

    if (selectedCafe || keyword.length < 2) {
      setSuggestions([]);
      setIsSearching(false);
      return;
    }

    const searchTimer = setTimeout(async () => {
      try {
        setIsSearching(true);

        const { data, error } = await supabase
          .from("cafes")
          .select(
            "id, nama, kategori, rating, harga, jam_buka, lokasi, gambar"
          )
          .ilike("nama", `${keyword}%`)
          .order("nama", { ascending: true })
          .limit(10);

        if (error) throw error;

        if (isActive) {
          setSuggestions(data || []);
        }
      } catch (error: any) {
        console.error("Gagal mencari kafe:", error.message);

        if (isActive) {
          setSuggestions([]);
        }
      } finally {
        if (isActive) {
          setIsSearching(false);
        }
      }
    }, 300);

    return () => {
      isActive = false;
      clearTimeout(searchTimer);
    };
  }, [searchQuery, selectedCafe]);

  // PILIH KAFE DARI SARAN
  const handleSelectCafe = (cafe: Cafe) => {
    setSelectedCafe(cafe);
    setSearchQuery(cafe.nama);
    setSuggestions([]);
  };

  // SIMPAN KAFE KE FAVORIT
  const handleAddFavorite = async () => {
    if (!selectedCafe || submitting) return;

    setSubmitting(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        Alert.alert("Akses Ditolak", "Silakan login terlebih dahulu.");
        return;
      }

      // CEK APAKAH KAFE SUDAH ADA DI FAVORIT
      const alreadyFavorite = spots.some(
        (item) => item.cafe_id === selectedCafe.id
      );

      if (alreadyFavorite) {
        Alert.alert(
          "Sudah Favorit",
          "Kafe ini sudah ada di daftar favorit kamu."
        );
        return;
      }

      const { data, error } = await supabase
        .from("spots")
        .insert({
          user_id: user.id,
          cafe_id: selectedCafe.id,
          name: selectedCafe.nama,
          category: selectedCafe.kategori,
          location: selectedCafe.lokasi,
          rating: Math.round(Number(selectedCafe.rating ?? 0)),
        })
        .select()
        .single();

      if (error) throw error;

      setSpots((prev) => [data, ...prev]);

      try {
        await scheduleVisitReminder(
          user.id,
          selectedCafe.id,
          selectedCafe.nama
        );
      } catch (notificationError) {
        console.log("Gagal menjadwalkan pengingat:", notificationError);
      }

      setSearchQuery("");
      setSelectedCafe(null);
      setSuggestions([]);

      Alert.alert(
        "Berhasil",
        `${selectedCafe.nama} berhasil ditambahkan ke favorit.`
      );
    } catch (error: any) {
      Alert.alert("Gagal Menyimpan", error.message);
    } finally {
      setSubmitting(false);
    }
  };

  // UBAH STATUS KUNJUNGAN FAVORIT
  const handleToggleVisited = async (item: Spot) => {
    if (updatingSpotId) return;

    const nextVisited = !item.is_visited;
    setUpdatingSpotId(item.id);

    try {
      const { data, error } = await supabase
        .from("spots")
        .update({
          is_visited: nextVisited,
          visited_at: nextVisited ? new Date().toISOString() : null,
        })
        .eq("id", item.id)
        .eq("user_id", item.user_id)
        .select()
        .single();

      if (error) throw error;

      setSpots((prev) =>
        prev.map((spot) => (spot.id === item.id ? data : spot))
      );

      try {
        if (nextVisited) {
          await scheduleReviewReminder(
            item.user_id,
            item.cafe_id,
            item.name
          );
        } else {
          await scheduleVisitReminder(
            item.user_id,
            item.cafe_id,
            item.name
          );
        }
      } catch (notificationError) {
        console.log("Gagal mengatur pengingat:", notificationError);
      }

      Alert.alert(
        nextVisited ? "Kunjungan Dicatat" : "Status Dibatalkan",
        nextVisited
          ? `${item.name} ditandai sudah dikunjungi.`
          : `Status kunjungan ${item.name} berhasil dibatalkan.`
      );
    } catch (error: any) {
      Alert.alert("Gagal Mengubah Status", error.message);
    } finally {
      setUpdatingSpotId(null);
    }
  };

  // BUKA FORM JADWAL KUNJUNGAN KHUSUS
  const handleOpenSchedule = (item: Spot) => {
    setScheduleSpot(item);
    setScheduleDate(new Date(Date.now() + 60 * 60 * 1000));
    setScheduleStep("date");
    setScheduleModalVisible(true);
  };

  const handleSaveSchedule = async () => {
    if (!scheduleSpot || savingSchedule) return;

    if (scheduleDate.getTime() <= Date.now()) {
      Alert.alert("Waktu Tidak Valid", "Pilih tanggal dan waktu di masa depan.");
      return;
    }

    setSavingSchedule(true);
    try {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (error) throw error;
      if (!user) {
        Alert.alert("Akses Ditolak", "Silakan login terlebih dahulu.");
        return;
      }

      await scheduleCustomVisit(
        user.id,
        scheduleSpot.cafe_id,
        scheduleSpot.name,
        scheduleDate
      );

      setCustomSchedules((prev) => ({
        ...prev,
        [scheduleSpot.cafe_id]: scheduleDate.toISOString(),
      }));
      setScheduleModalVisible(false);
      Alert.alert(
        "Jadwal Disimpan",
        `Kunjungan ke ${scheduleSpot.name} dijadwalkan pada ${scheduleDate.toLocaleString("id-ID", {
          dateStyle: "medium",
          timeStyle: "short",
        })}.`
      );
    } catch (error: any) {
      Alert.alert(
        "Gagal Menyimpan Jadwal",
        error?.message || "Terjadi kesalahan saat membuat jadwal."
      );
    } finally {
      setSavingSchedule(false);
    }
  };

  const handleDateTimeChange = (
    event: DateTimePickerEvent,
    selectedDate?: Date
  ) => {
    if (Platform.OS === "android" && event.type === "dismissed") return;
    if (!selectedDate) return;

    const updatedDate = new Date(scheduleDate);
    if (scheduleStep === "date") {
      updatedDate.setFullYear(
        selectedDate.getFullYear(),
        selectedDate.getMonth(),
        selectedDate.getDate()
      );
    } else {
      updatedDate.setHours(
        selectedDate.getHours(),
        selectedDate.getMinutes(),
        0,
        0
      );
    }
    setScheduleDate(updatedDate);
  };

  // HAPUS FAVORIT
  const handleDeleteSpot = (id: string) => {
    Alert.alert(
      "Hapus Favorit",
      "Yakin ingin menghapus kafe ini dari favorit?",
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            const previousSpots = [...spots];

            setSpots((prev) =>
              prev.filter((item) => item.id !== id)
            );

            const { error } = await supabase
              .from("spots")
              .delete()
              .eq("id", id);

            if (error) {
              setSpots(previousSpots);
              Alert.alert("Gagal Menghapus", error.message);
            }
            else {
              try {
                const {
                  data: { user },
                } = await supabase.auth.getUser();

                const deletedSpot = previousSpots.find(
                  (item) => item.id === id
                );

                if (user && deletedSpot) {
                  await cancelCafeReminders(
                    user.id,
                    deletedSpot.cafe_id
                  );
                }
              } catch (notificationError) {
                console.log(
                  "Gagal membatalkan pengingat:",
                  notificationError
                );
              }
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <Stack.Screen
        options={{
          headerShown: true,
          title: "Favorit Saya",
          headerStyle: {
            backgroundColor: "#356F60",
          },
          headerTintColor: "#FFFFFF",
          headerTitleStyle: {
            fontWeight: "700",
            fontSize: 18,
          },
          headerTitleAlign: "center",
          headerBackTitle: "Kembali",
        }}
      />
      
      {/* FORM PENCARIAN KAFE */}
      <View style={styles.formCard}>
        <Text style={styles.formTitle}>
          Tambahkan Kafe ke Favorit
        </Text>

        <Text style={styles.formHint}>
          Ketik minimal 2 huruf untuk mencari nama kafe.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Cari nama kafe, misalnya: na"
          placeholderTextColor="#727A7C"
          value={searchQuery}
          onChangeText={(value) => {
            setSearchQuery(value);
            setSelectedCafe(null);
          }}
          autoCorrect={false}
        />

        {/* LOADING PENCARIAN */}
        {isSearching && (
          <View style={styles.searchLoading}>
            <ActivityIndicator color="#246A59" size="small" />
            <Text style={styles.hintText}>Mencari kafe...</Text>
          </View>
        )}

        {/* HASIL AUTOCOMPLETE */}
        {suggestions.length > 0 && (
          <View style={styles.suggestionBox}>
            {suggestions.map((cafe) => (
              <TouchableOpacity
                key={cafe.id}
                style={styles.suggestionItem}
                onPress={() => handleSelectCafe(cafe)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.suggestionName}>
                    {cafe.nama}
                  </Text>

                  <Text style={styles.suggestionMeta}>
                    {cafe.kategori}
                    {cafe.lokasi ? ` • ${cafe.lokasi}` : ""}
                  </Text>
                </View>

                <Text style={styles.chooseText}>Pilih</Text>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {/* TIDAK ADA HASIL */}
        {!isSearching &&
          searchQuery.trim().length >= 2 &&
          !selectedCafe &&
          suggestions.length === 0 && (
            <Text style={styles.hintText}>
              Tidak ada kafe yang cocok. Coba nama lain.
            </Text>
          )}

        {/* KAFE TERPILIH */}
        {selectedCafe && (
          <View style={styles.selectedBox}>
            <Text style={styles.selectedLabel}>
              Kafe yang dipilih:
            </Text>

            <Text style={styles.selectedName}>
              ✓ {selectedCafe.nama}
            </Text>

            <Text style={styles.selectedMeta}>
              {selectedCafe.kategori}
              {selectedCafe.lokasi
                ? ` • ${selectedCafe.lokasi}`
                : ""}
            </Text>

            <TouchableOpacity
              onPress={() => {
                setSelectedCafe(null);
                setSearchQuery("");
              }}
            >
              <Text style={styles.changeText}>
                Ganti pilihan
              </Text>
            </TouchableOpacity>
          </View>
        )}

        <TouchableOpacity
          style={[
            styles.addBtn,
            (!selectedCafe || submitting) && styles.disabledBtn,
          ]}
          onPress={handleAddFavorite}
          disabled={!selectedCafe || submitting}
        >
          {submitting ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.addBtnText}>
              + Tambahkan ke Favorit
            </Text>
          )}
        </TouchableOpacity>
      </View>

      {/* DAFTAR FAVORIT */}
      <View style={styles.listHeader}>
        <Text style={styles.listTitle}>Daftar Favorit</Text>
        <Text style={styles.countText}>
          {spots.length} kafe
        </Text>
      </View>

      {isLoading ? (
        <View style={styles.center}>
          <ActivityIndicator size="large" color="#246A59" />
          <Text style={styles.loadingText}>
            Memuat daftar favorit...
          </Text>
        </View>
      ) : (
        <FlatList
          data={spots}
          keyExtractor={(item) => item.id}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              colors={["#246A59"]}
              onRefresh={() => {
                setRefreshing(true);
                fetchSpots();
              }}
            />
          }
          contentContainerStyle={styles.listContainer}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              Belum ada kafe favorit. Cari dan tambahkan kafe
              kesukaanmu!
            </Text>
          }
          renderItem={({ item }) => (
            <View style={styles.card}>
              <View style={{ flex: 1 }}>
                <Text style={styles.spotName}>
                  {item.name}
                </Text>

                <Text style={styles.spotMeta}>
                  {item.category}
                  {item.location ? ` • ${item.location}` : ""}
                </Text>
              </View>

              <View style={styles.spotActions}>
                {customSchedules[item.cafe_id] && (
                  <Text style={styles.scheduleInfo}>
                    Jadwal: {new Date(customSchedules[item.cafe_id]).toLocaleString("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </Text>
                )}

                <TouchableOpacity
                  onPress={() => handleOpenSchedule(item)}
                  style={styles.scheduleBtn}
                >
                  <Text style={styles.scheduleText}>
                    {customSchedules[item.cafe_id] ? "Ubah Jadwal" : "Jadwalkan"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleToggleVisited(item)}
                  style={[
                    styles.visitedBtn,
                    item.is_visited && styles.visitedBtnActive,
                    updatingSpotId === item.id && styles.disabledBtn,
                  ]}
                  disabled={updatingSpotId !== null}
                >
                  {updatingSpotId === item.id ? (
                    <ActivityIndicator size="small" color="#246A59" />
                  ) : (
                    <Text
                      style={[
                        styles.visitedText,
                        item.is_visited && styles.visitedTextActive,
                      ]}
                    >
                      {item.is_visited
                        ? "Batalkan Kunjungan"
                        : "Tandai Dikunjungi"}
                    </Text>
                  )}
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={() => handleDeleteSpot(item.id)}
                  style={styles.deleteBtn}
                >
                  <Text style={styles.deleteText}>Hapus</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      <Modal
        visible={scheduleModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setScheduleModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.scheduleModal}>
            <Text style={styles.modalTitle}>Jadwalkan Kunjungan</Text>
            <Text style={styles.modalCafeName}>{scheduleSpot?.name}</Text>
            <Text style={styles.modalHint}>
              {scheduleStep === "date"
                ? "Pilih tanggal kunjungan"
                : "Pilih jam kunjungan"}
            </Text>

            <DateTimePicker
              value={scheduleDate}
              mode={scheduleStep}
              display={Platform.OS === "ios" ? "spinner" : "default"}
              minimumDate={scheduleStep === "date" ? new Date() : undefined}
              onChange={handleDateTimeChange}
              style={styles.dateTimePicker}
              themeVariant="light"
              textColor="#1D302C"
            />

            <Text style={styles.selectedDateText}>
              {scheduleDate.toLocaleString("id-ID", {
                dateStyle: "full",
                timeStyle: "short",
              })}
            </Text>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setScheduleModalVisible(false)}
                disabled={savingSchedule}
              >
                <Text style={styles.modalCancelText}>Batal</Text>
              </TouchableOpacity>

              {scheduleStep === "date" ? (
                <TouchableOpacity
                  style={styles.modalSaveBtn}
                  onPress={() => setScheduleStep("time")}
                >
                  <Text style={styles.modalSaveText}>Lanjut Pilih Jam</Text>
                </TouchableOpacity>
              ) : (
                <TouchableOpacity
                  style={[styles.modalSaveBtn, savingSchedule && styles.disabledBtn]}
                  onPress={handleSaveSchedule}
                  disabled={savingSchedule}
                >
                  {savingSchedule ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalSaveText}>Simpan Jadwal</Text>
                  )}
                </TouchableOpacity>
              )}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F4F7F6",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 22,
    paddingTop: 14,
    paddingBottom: 14,
    gap: 12,
  },
  backBtn: {
    backgroundColor: "#E6F2EE",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  backBtnText: {
    color: "#246A59",
    fontWeight: "700",
    fontSize: 13,
  },
  headerTitle: {
    fontSize: 20,
    fontWeight: "800",
    color: "#1D302C",
  },
  formCard: {
    backgroundColor: "#FFFFFF",
    marginHorizontal: 22,
    padding: 16,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E0E7E3",
    marginBottom: 16,
    gap: 10,
  },
  formTitle: {
    fontSize: 17,
    fontWeight: "700",
    color: "#1D302C",
  },
  formHint: {
    fontSize: 13,
    color: "#687370",
  },
  input: {
    backgroundColor: "#F4F7F6",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 15,
    borderWidth: 1,
    borderColor: "#DCE5E1",
    color: "#1D302C",
  },
  searchLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  hintText: {
    fontSize: 13,
    color: "#687370",
    marginTop: 4,
  },
  suggestionBox: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#DCE5E1",
    borderRadius: 8,
    overflow: "hidden",
  },
  suggestionItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 13,
    borderBottomWidth: 1,
    borderBottomColor: "#EDF1EF",
  },
  suggestionName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#1D302C",
  },
  suggestionMeta: {
    fontSize: 12,
    color: "#687370",
    marginTop: 4,
  },
  chooseText: {
    color: "#246A59",
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 10,
  },
  selectedBox: {
    backgroundColor: "#E6F2EE",
    borderRadius: 8,
    padding: 12,
    gap: 4,
  },
  selectedLabel: {
    color: "#586361",
    fontSize: 12,
  },
  selectedName: {
    color: "#246A59",
    fontSize: 15,
    fontWeight: "800",
  },
  selectedMeta: {
    color: "#586361",
    fontSize: 12,
  },
  changeText: {
    color: "#246A59",
    fontSize: 12,
    fontWeight: "700",
    marginTop: 5,
  },
  addBtn: {
    backgroundColor: "#246A59",
    paddingVertical: 13,
    borderRadius: 8,
    alignItems: "center",
  },
  disabledBtn: {
    backgroundColor: "#9AAFA8",
    opacity: 0.6,
  },
  addBtnText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 14,
  },
  listHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 22,
    marginBottom: 12,
  },
  listTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: "#1D302C",
  },
  countText: {
    fontSize: 13,
    color: "#687370",
  },
  listContainer: {
    paddingHorizontal: 22,
    paddingBottom: 28,
    flexGrow: 1,
  },
  card: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    padding: 15,
    borderRadius: 10,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: "#E0E7E3",
  },
  spotName: {
    fontSize: 16,
    fontWeight: "700",
    color: "#1D302C",
  },
  spotMeta: {
    fontSize: 13,
    color: "#586361",
    marginTop: 4,
  },
  spotActions: {
    alignItems: "flex-end",
    gap: 8,
    marginLeft: 10,
    flexShrink: 0,
  },
  scheduleBtn: {
    backgroundColor: "#246A59",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 6,
    minWidth: 125,
    alignItems: "center",
  },
  scheduleText: {
    color: "#FFFFFF",
    fontWeight: "700",
    fontSize: 11,
  },
  scheduleInfo: {
    color: "#246A59",
    fontSize: 10,
    maxWidth: 145,
    textAlign: "right",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  scheduleModal: {
    width: "100%",
    maxWidth: 420,
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    padding: 20,
    gap: 12,
  },
  modalTitle: {
    color: "#1D302C",
    fontSize: 19,
    fontWeight: "800",
  },
  modalCafeName: {
    color: "#246A59",
    fontSize: 15,
    fontWeight: "700",
  },
  modalHint: {
    color: "#687370",
    fontSize: 13,
  },
  dateTimePicker: {
    alignSelf: "center",
  },
  selectedDateText: {
    color: "#1D302C",
    fontSize: 13,
    textAlign: "center",
    fontWeight: "600",
  },
  modalActions: {
    flexDirection: "row",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 8,
  },
  modalCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 8,
    backgroundColor: "#EEF2F0",
  },
  modalCancelText: {
    color: "#586361",
    fontWeight: "700",
  },
  modalSaveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderRadius: 8,
    backgroundColor: "#246A59",
  },
  modalSaveText: {
    color: "#FFFFFF",
    fontWeight: "700",
  },
  visitedBtn: {
    backgroundColor: "#E6F2EE",
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 6,
    minWidth: 125,
    alignItems: "center",
  },
  visitedBtnActive: {
    backgroundColor: "#246A59",
  },
  visitedText: {
    color: "#246A59",
    fontWeight: "700",
    fontSize: 11,
  },
  visitedTextActive: {
    color: "#FFFFFF",
  },
  deleteBtn: {
    backgroundColor: "#FEE2E2",
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 6,
  },
  deleteText: {
    color: "#DC2626",
    fontWeight: "700",
    fontSize: 12,
  },
  center: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
  },
  loadingText: {
    marginTop: 10,
    color: "#586361",
  },
  emptyText: {
    textAlign: "center",
    color: "#687370",
    marginTop: 35,
    paddingHorizontal: 30,
  },
});
