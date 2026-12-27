import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
import * as ImagePicker from "expo-image-picker";
import {
  ActivityIndicator,
  Alert,
  Image,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { supabase } from "@/lib/supabase";
import { cancelReviewReminder, scheduleVisitReminder } from "@/services/spotReminders";
import { uploadReviewPhoto } from "@/lib/reviewPhotos";

type ReviewPhoto = {
  id: string;
  photo_url: string;
  reviewer_name: string;
  rating: number;
  comment: string;
  created_at: string;
};

export default function DetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [savingFavorite, setSavingFavorite] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  // Foto dari kamera atau galeri menggunakan state yang sama
  const [selectedPhoto, setSelectedPhoto] = useState<string | null>(null);
  const [photoSource, setPhotoSource] = useState("");

  // Rating dan komentar
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");

  // Data foto yang sudah tersimpan
  const [reviewPhotos, setReviewPhotos] = useState<ReviewPhoto[]>([]);
  const [loadedCafe, setLoadedCafe] = useState<{
    nama: string;
    kategori: string;
    rating: number | null;
    harga: string | null;
    jam_buka: string | null;
    lokasi: string | null;
    gambar: string | null;
  } | null>(null);

  const {
    id,
    nama,
    kategori,
    rating,
    harga,
    jamBuka,
    lokasi,
    gambar,
    capturedPhoto: capturedPhotoParam,
  } = useLocalSearchParams<{
    id: string;
    nama: string;
    kategori: string;
    rating: string;
    harga: string;
    jamBuka: string;
    lokasi: string;
    gambar: string;
    capturedPhoto?: string;
  }>();

  const cafeId = Number(id);

  // Jika dibuka dari notifikasi, parameter yang tersedia hanya ID kafe.
  // Ambil detail lengkap dari tabel cafes agar halaman tetap terisi.
  useEffect(() => {
    const hasCafeDetails =
      Boolean(nama) &&
      Boolean(kategori) &&
      Boolean(harga) &&
      Boolean(lokasi);

    if (!Number.isFinite(cafeId) || cafeId <= 0 || hasCafeDetails) return;

    let isActive = true;

    const fetchCafeDetails = async () => {
      try {
        const { data, error } = await supabase
          .from("cafes")
          .select("id, nama, kategori, rating, harga, jam_buka, lokasi, gambar")
          .eq("id", cafeId)
          .single();

        if (error) throw error;

        if (isActive && data) {
          setLoadedCafe(data);
        }
      } catch (error: any) {
        console.error("Gagal memuat detail kafe dari notifikasi:", error.message);
        if (isActive) {
          Alert.alert(
            "Kafe Tidak Ditemukan",
            "Informasi kafe tidak dapat dimuat. Silakan coba buka dari daftar kafe."
          );
        }
      }
    };

    void fetchCafeDetails();

    return () => {
      isActive = false;
    };
  }, [cafeId, nama, kategori, harga, lokasi]);

  const displayNama = nama || loadedCafe?.nama || "";
  const displayKategori = kategori || loadedCafe?.kategori || "";
  const displayRating = rating || String(loadedCafe?.rating ?? "");
  const displayHarga = harga || loadedCafe?.harga || "-";
  const displayJamBuka = jamBuka || loadedCafe?.jam_buka || "-";
  const displayLokasi = lokasi || loadedCafe?.lokasi || "-";
  const displayGambar = gambar || loadedCafe?.gambar || "";

  // Menerima foto dari kamera Rudi
  useEffect(() => {
    if (capturedPhotoParam) {
      const photo = Array.isArray(capturedPhotoParam)
        ? capturedPhotoParam[0]
        : capturedPhotoParam;

      setSelectedPhoto(photo);
      setPhotoSource("Kamera");
    }
  }, [capturedPhotoParam]);

  // Mengambil foto yang sudah tersimpan di Supabase
  const loadReviewPhotos = async () => {
    if (!Number.isFinite(cafeId) || cafeId <= 0) return;

    setLoadingPhotos(true);

    try {
      // Mengambil review berdasarkan cafe
      const { data: reviews, error: reviewError } = await supabase
        .from("reviews")
        .select("id, reviewer_name, rating, comment")
        .eq("cafe_id", cafeId);

      if (reviewError) throw reviewError;

      if (!reviews || reviews.length === 0) {
        setReviewPhotos([]);
        return;
      }

      const reviewIds = reviews.map((review) => review.id);

      // Mengambil foto berdasarkan review_id
      const { data: photos, error: photoError } = await supabase
        .from("review_photos")
        .select("id, photo_url, review_id, created_at")
        .in("review_id", reviewIds)
        .order("created_at", { ascending: false });

      if (photoError) throw photoError;

      const formattedPhotos: ReviewPhoto[] = (photos || []).map((photo) => {
        const relatedReview = reviews.find(
          (review) => review.id === photo.review_id
        );

        return {
          id: photo.id,
          photo_url: photo.photo_url,
          reviewer_name: relatedReview?.reviewer_name || "Pengguna",
          rating: relatedReview?.rating || 5,
          comment: relatedReview?.comment || "",
          created_at: photo.created_at,
        };
      });

      const linked = new Set((photos || []).map(p=>p.review_id));
      const textOnly:ReviewPhoto[]=reviews.filter(r=>!linked.has(r.id)).map(r=>({
        id:"text-"+r.id, photo_url:"", reviewer_name:r.reviewer_name||"Pengguna",
        rating:r.rating||0,comment:r.comment||"",created_at:""
      }));
      setReviewPhotos([...textOnly,...formattedPhotos]);
    } catch (error: any) {
      console.log("Gagal mengambil foto:", error.message);
    } finally {
      setLoadingPhotos(false);
    }
  };

  useEffect(() => {
    loadReviewPhotos();
  }, [id]);

  // Kembali ke halaman sebelumnya
  const handleBackNavigation = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  // Membuka kamera langsung
  const handleOpenCamera = () => {
    router.push({
      pathname: "/camera",
      params: {
        id: String(id ?? ""),
        nama: String(displayNama ?? ""),
        kategori: String(displayKategori ?? ""),
        rating: String(displayRating ?? ""),
        harga: String(displayHarga ?? ""),
        jamBuka: String(displayJamBuka ?? ""),
        lokasi: String(displayLokasi ?? ""),
        gambar: String(displayGambar ?? ""),
      },
    });
  };

  // Membuka galeri menggunakan Expo Image Picker
  const handlePickImage = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          "Izin Galeri Diperlukan",
          "Izinkan aplikasi mengakses galeri untuk memilih foto."
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsEditing: true,
        quality: 0.8,
      });

      if (!result.canceled && result.assets.length > 0) {
        setSelectedPhoto(result.assets[0].uri);
        setPhotoSource("Galeri");
      }
    } catch (error: any) {
      Alert.alert("Gagal Membuka Galeri", error.message);
    }
  };

  // Menghapus foto sementara
  const handleRemovePhoto = () => {
    setSelectedPhoto(null);
    setPhotoSource("");
  };

  // Mengirim rating, komentar, dan foto
  const handleSubmitReview = async () => {
    if (submitting) return;

    if (!Number.isFinite(cafeId) || cafeId <= 0) {
      Alert.alert("Gagal", "ID cafe tidak valid.");
      return;
    }

    if (!reviewComment.trim()) {
      Alert.alert(
        "Komentar Kosong",
        "Silakan tuliskan pengalamanmu terlebih dahulu."
      );
      return;
    }

    setSubmitting(true);

    try {
      // Memeriksa akun yang sedang login
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        Alert.alert(
          "Login Diperlukan",
          "Silakan login terlebih dahulu untuk mengirim review."
        );
        return;
      }

      const reviewerName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split("@")[0] ||
        "Pengguna";

      // 1. Menyimpan review ke tabel reviews
      const { data: newReview, error: reviewError } = await supabase
        .from("reviews")
        .insert({
          cafe_id: cafeId,
          user_id: user.id,
          reviewer_name: reviewerName,
          rating: reviewRating,
          comment: reviewComment.trim(),
        })
        .select("id")
        .single();

      if (reviewError) throw reviewError;

      try {
        await cancelReviewReminder(user.id, cafeId);
      } catch (notificationError) {
        console.log(
          "Gagal membatalkan pengingat ulasan:",
          notificationError
        );
      }

      // 2. Upload foto jika pengguna memilih atau mengambil foto
      let photoUploadFailed = false;
      let photoErrorMessage = "";

      if (selectedPhoto) {
        try {
          await uploadReviewPhoto(
            selectedPhoto,
            cafeId,
            newReview.id
          );
        } catch (error: any) {
          photoUploadFailed = true;
          photoErrorMessage = error.message;
          console.error("Upload foto gagal:", error);
        }
      }

      // 3. Membersihkan form
      setReviewComment("");
      setReviewRating(5);
      setSelectedPhoto(null);
      setPhotoSource("");

      // 4. Memuat ulang foto dari Supabase
      await loadReviewPhotos();

      if (photoUploadFailed) {
        Alert.alert(
          "Review Tersimpan",
          `Review berhasil disimpan, tetapi upload foto gagal: ${photoErrorMessage}`
        );
      } else {
        Alert.alert(
          "Berhasil!",
          selectedPhoto
            ? "Review dan foto berhasil disimpan."
            : "Review berhasil disimpan."
        );
      }
    } catch (error: any) {
      console.error("Submit review error:", error);

      Alert.alert(
        "Gagal Mengirim Review",
        error.message || "Terjadi kesalahan."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // Menyimpan cafe ke Catatan Nongkrongku
  const handleSaveFavorite = async () => {
    if (savingFavorite) return;

    setSavingFavorite(true);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) {
        Alert.alert(
          "Info",
          "Silakan login terlebih dahulu untuk menyimpan tempat."
        );
        return;
      }

      const { error } = await supabase.from("spots").insert([
        {
          cafe_id: cafeId,
          name: displayNama,
          category: displayKategori,
          location: displayLokasi,
          rating: Math.round(Number(displayRating)) || 5,
          user_id: user.id,
        },
      ]);

      if (error) throw error;

      try {
        await scheduleVisitReminder(user.id, cafeId, displayNama);
      } catch (notificationError) {
        console.log("Gagal menjadwalkan pengingat kunjungan:", notificationError);
      }

      Alert.alert(
        "Tersimpan!",
        `${displayNama} berhasil ditambahkan ke Catatan Nongkrongku.`
      );
    } catch (error: any) {
      Alert.alert("Gagal Menyimpan", error.message);
    } finally {
      setSavingFavorite(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{
        paddingTop: 12,
        paddingBottom: insets.bottom + 24,
      }}
    >
      {/* Gambar utama cafe */}
      {displayGambar ? (
        <Image
          source={{ uri: String(displayGambar) }}
          style={styles.image}
          resizeMode="cover"
        />
      ) : null}

      <View style={styles.content}>
        <Text style={styles.category}>{displayKategori}</Text>

        <Text style={styles.title}>{displayNama}</Text>

        <Text style={styles.rating}>
          ⭐ Rating Cafe: {displayRating}
        </Text>

        {/* Informasi cafe */}
        <View style={styles.infoCard}>
          <Text style={styles.label}>Harga</Text>
          <Text style={styles.value}>{displayHarga}</Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.label}>Jam Buka</Text>
          <Text style={styles.value}>{displayJamBuka}</Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.label}>Lokasi</Text>
          <Text style={styles.value}>{displayLokasi}</Text>
        </View>

        <Text style={styles.idText}>ID Tempat: {id}</Text>

        {/* SATU SECTION: KAMERA, GALERI, REVIEW, DAN RATING */}
        <View style={styles.reviewCard}>
          <Text style={styles.sectionTitle}>
            Foto & Review Cafe
          </Text>

          <Text style={styles.description}>
            Bagikan pengalamanmu dengan foto dan ulasan cafe ini.
          </Text>

          {/* Preview foto */}
          {selectedPhoto ? (
            <View>
              <Image
                source={{ uri: selectedPhoto }}
                style={styles.previewImage}
                resizeMode="cover"
              />

              <Text style={styles.photoSourceText}>
                Foto dipilih dari: {photoSource}
              </Text>

              <TouchableOpacity
                style={styles.removeButton}
                onPress={handleRemovePhoto}
              >
                <Text style={styles.removeText}>
                  Hapus Foto Pilihan
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            <View style={styles.emptyPhoto}>
              <Text style={styles.cameraIcon}>📷</Text>

              <Text style={styles.emptyText}>
                Belum ada foto dipilih
              </Text>
            </View>
          )}

          {/* Dua tombol foto */}
          <TouchableOpacity
            style={styles.photoButton}
            onPress={handleOpenCamera}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>
              📷 Ambil Foto dari Kamera
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.galleryButton}
            onPress={handlePickImage}
            activeOpacity={0.8}
          >
            <Text style={styles.buttonText}>
              🖼️ Pilih Foto dari Galeri
            </Text>
          </TouchableOpacity>

          {/* Rating bintang */}
          <Text style={styles.labelReview}>
            Berikan Rating
          </Text>

          <View style={styles.stars}>
            {[1, 2, 3, 4, 5].map((star) => (
              <TouchableOpacity
                key={star}
                onPress={() => setReviewRating(star)}
                activeOpacity={0.7}
              >
                <Text style={styles.star}>
                  {star <= reviewRating ? "⭐" : "☆"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.ratingCaption}>
            {reviewRating} dari 5 bintang
          </Text>

          {/* Input komentar */}
          <TextInput
            style={styles.reviewInput}
            value={reviewComment}
            onChangeText={setReviewComment}
            placeholder="Tulis pengalamanmu di cafe ini..."
            placeholderTextColor="#94A3B8"
            multiline
            textAlignVertical="top"
          />

          {/* Tombol submit */}
          <TouchableOpacity
            style={[
              styles.submitButton,
              submitting && styles.disabledButton,
            ]}
            onPress={handleSubmitReview}
            disabled={submitting}
            activeOpacity={0.8}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.buttonText}>
                Kirim Review dan Foto
              </Text>
            )}
          </TouchableOpacity>

          {/* Foto tersimpan */}
          <View style={styles.sectionDivider} />

          <Text style={styles.sectionTitle}>
            Ulasan Pengunjung
          </Text>

          {loadingPhotos ? (
            <ActivityIndicator
              color="#0D9488"
              style={{ marginTop: 20 }}
            />
          ) : reviewPhotos.length === 0 ? (
            <Text style={styles.emptyReviews}>
              Belum ada ulasan untuk cafe ini.
            </Text>
          ) : (
            reviewPhotos.map((photo) => (
              <View key={photo.id} style={styles.savedReview}>
                {!!photo.photo_url && <Image
                  source={{ uri: photo.photo_url }}
                  style={styles.savedPhoto}
                  resizeMode="cover"
                />}

                <Text style={styles.savedUploader}>
                  Diunggah oleh: {photo.reviewer_name}
                </Text>

                <Text style={styles.savedRating}>
                  {"⭐".repeat(photo.rating)}
                </Text>

                <Text style={styles.savedComment}>
                  {photo.comment}
                </Text>

                {!!photo.created_at && <Text style={styles.photoDate}>
                  {new Date(photo.created_at).toLocaleDateString("id-ID")}
                </Text>}
              </View>
            ))
          )}
        </View>

        {/* Simpan cafe ke Catatan Nongkrongku */}
        <TouchableOpacity
          style={styles.saveCloudButton}
          onPress={handleSaveFavorite}
          activeOpacity={0.8}
          disabled={savingFavorite}
        >
          {savingFavorite ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.buttonText}>
              ★ Simpan ke Catatanku (Cloud)
            </Text>
          )}
        </TouchableOpacity>

        {/* Kembali */}
        <TouchableOpacity
          style={styles.backButton}
          onPress={handleBackNavigation}
          activeOpacity={0.8}
        >
          <Text style={styles.buttonText}>
            Kembali ke Beranda
          </Text>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#F8FAFC",
  },

  image: {
    width: "100%",
    height: 240,
    backgroundColor: "#E2E8F0",
  },

  content: {
    padding: 20,
  },

  category: {
    color: "#0D9488",
    fontSize: 14,
    fontWeight: "600",
    marginBottom: 8,
  },

  title: {
    color: "#0F172A",
    fontSize: 26,
    fontWeight: "bold",
    marginBottom: 12,
  },

  rating: {
    color: "#334155",
    fontSize: 16,
    marginBottom: 20,
  },

  infoCard: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  label: {
    color: "#64748B",
    fontSize: 13,
    marginBottom: 6,
  },

  value: {
    color: "#0F172A",
    fontSize: 16,
    fontWeight: "500",
  },

  idText: {
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 8,
  },

  // Satu card seluruh fitur Helmi dan Rudi
  reviewCard: {
    backgroundColor: "#FFFFFF",
    padding: 18,
    marginTop: 22,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },

  sectionTitle: {
    color: "#0F172A",
    fontSize: 22,
    fontWeight: "bold",
    marginBottom: 10,
  },

  description: {
    fontSize: 14,
    color: "#64748B",
    marginBottom: 18,
    lineHeight: 21,
  },

  emptyPhoto: {
    height: 180,
    backgroundColor: "#F1F5F9",
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },

  cameraIcon: {
    fontSize: 42,
    marginBottom: 10,
  },

  emptyText: {
    color: "#64748B",
    fontSize: 14,
  },

  previewImage: {
    width: "100%",
    height: 220,
    borderRadius: 12,
    marginBottom: 8,
  },

  photoSourceText: {
    color: "#16A34A",
    fontSize: 13,
    fontWeight: "600",
    marginTop: 6,
  },

  removeButton: {
    alignItems: "center",
    padding: 10,
  },

  removeText: {
    color: "#DC2626",
    fontWeight: "600",
  },

  photoButton: {
    backgroundColor: "#246A59",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 10,
  },

  galleryButton: {
    backgroundColor: "#246A59",
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: "center",
    marginBottom: 22,
  },

  buttonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "bold",
    textAlign: "center",
  },

  labelReview: {
    color: "#334155",
    fontSize: 16,
    fontWeight: "600",
    marginBottom: 8,
  },

  stars: {
    flexDirection: "row",
    alignItems: "center",
  },

  star: {
    fontSize: 36,
    marginRight: 8,
  },

  ratingCaption: {
    color: "#64748B",
    fontSize: 13,
    marginTop: 6,
    marginBottom: 14,
  },

  reviewInput: {
    minHeight: 130,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: "#0F172A",
    backgroundColor: "#FFFFFF",
    marginBottom: 18,
  },

  submitButton: {
    backgroundColor: "#0D9488",
    paddingVertical: 17,
    borderRadius: 12,
    alignItems: "center",
  },

  disabledButton: {
    opacity: 0.6,
  },

  sectionDivider: {
    height: 1,
    backgroundColor: "#E2E8F0",
    marginVertical: 24,
  },

  emptyReviews: {
    color: "#64748B",
    marginTop: 10,
    textAlign: "center",
  },

  savedReview: {
    marginTop: 16,
    paddingBottom: 16,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0",
  },

  savedPhoto: {
    width: "100%",
    height: 210,
    borderRadius: 12,
  },

  savedUploader: {
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 10,
  },

  savedRating: {
    fontSize: 17,
    marginTop: 5,
  },

  savedComment: {
    fontSize: 14,
    color: "#334155",
    marginTop: 6,
  },

  photoDate: {
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 6,
  },

  saveCloudButton: {
    backgroundColor: "#0D9488",
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 24,
  },

  backButton: {
    backgroundColor: "#246A59",
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 12,
  },
});
