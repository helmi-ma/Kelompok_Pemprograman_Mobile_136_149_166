
import { useEffect, useState } from "react";
import { useLocalSearchParams, useRouter } from "expo-router";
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
import { uploadReviewPhoto } from "@/lib/reviewPhotos";

type ReviewPhoto = {
  id: string;
  photo_url: string;
  reviewer_name: string;
  created_at: string;
};

export default function DetailScreen() {
  const insets = useSafeAreaInsets();
  const router = useRouter();

  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [loadingPhotos, setLoadingPhotos] = useState(false);

  const [capturedPhoto, setCapturedPhoto] = useState<string | null>(null);
  const [reviewRating, setReviewRating] = useState("5");
  const [reviewComment, setReviewComment] = useState("");
  const [reviewPhotos, setReviewPhotos] = useState<ReviewPhoto[]>([]);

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

  // Menerima foto dari halaman kamera
  useEffect(() => {
    if (capturedPhotoParam) {
      const photo = Array.isArray(capturedPhotoParam)
        ? capturedPhotoParam[0]
        : capturedPhotoParam;

      setCapturedPhoto(photo);
    }
  }, [capturedPhotoParam]);

  // Mengambil foto yang sudah tersimpan
  const loadReviewPhotos = async () => {
    if (!Number.isFinite(cafeId) || cafeId <= 0) return;

    setLoadingPhotos(true);

    try {
      // Ambil semua review untuk cafe ini
      const { data: reviews, error: reviewError } = await supabase
        .from("reviews")
        .select("id, reviewer_name")
        .eq("cafe_id", cafeId);

      if (reviewError) throw reviewError;

      if (!reviews || reviews.length === 0) {
        setReviewPhotos([]);
        return;
      }

      const reviewIds = reviews.map((review) => review.id);

      // Ambil foto berdasarkan review_id
      const { data: photos, error: photoError } = await supabase
        .from("review_photos")
        .select("id, photo_url, review_id, created_at")
        .in("review_id", reviewIds)
        .order("created_at", { ascending: false });

      if (photoError) throw photoError;

      const photoList: ReviewPhoto[] = (photos || []).map((photo) => {
        const relatedReview = reviews.find(
          (review) => review.id === photo.review_id
        );

        return {
          id: photo.id,
          photo_url: photo.photo_url,
          created_at: photo.created_at,
          reviewer_name: relatedReview?.reviewer_name || "Pengguna",
        };
      });

      setReviewPhotos(photoList);
    } catch (error: any) {
      console.error("Gagal mengambil foto:", error.message);
    } finally {
      setLoadingPhotos(false);
    }
  };

  useEffect(() => {
    loadReviewPhotos();
  }, [id]);

  // Navigasi kembali
  const handleBackNavigation = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  // Membuka kamera
  const handleOpenCamera = () => {
    router.push({
      pathname: "/camera",
      params: {
        id: String(id ?? ""),
        nama: String(nama ?? ""),
        kategori: String(kategori ?? ""),
        rating: String(rating ?? ""),
        harga: String(harga ?? ""),
        jamBuka: String(jamBuka ?? ""),
        lokasi: String(lokasi ?? ""),
        gambar: String(gambar ?? ""),
      },
    });
  };

  // Menyimpan cafe ke favorit
  const handleSaveFavorite = async () => {
    if (saving) return;

    setSaving(true);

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
          name: nama,
          category: kategori,
          location: lokasi,
          rating: Math.round(Number(rating)) || 5,
          user_id: user.id,
        },
      ]);

      if (error) throw error;

      Alert.alert(
        "Tersimpan!",
        `${nama} berhasil ditambahkan ke Catatan Nongkrongku.`
      );
    } catch (error: any) {
      Alert.alert("Gagal Menyimpan", error.message);
    } finally {
      setSaving(false);
    }
  };

  // Mengirim ulasan dan mengunggah foto
  const handleSubmitReview = async () => {
    if (submitting) return;

    if (!Number.isFinite(cafeId) || cafeId <= 0) {
      Alert.alert("Gagal", "ID cafe tidak valid.");
      return;
    }

    const numericRating = Number(reviewRating);

    if (
      !Number.isInteger(numericRating) ||
      numericRating < 1 ||
      numericRating > 5
    ) {
      Alert.alert("Rating tidak valid", "Masukkan rating antara 1 sampai 5.");
      return;
    }

    if (!reviewComment.trim()) {
      Alert.alert("Komentar kosong", "Silakan tuliskan komentar ulasan.");
      return;
    }

    setSubmitting(true);

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError) throw userError;

      if (!user) {
        Alert.alert("Info", "Silakan login terlebih dahulu.");
        return;
      }

      const reviewerName =
        user.user_metadata?.full_name ||
        user.user_metadata?.name ||
        user.email?.split("@")[0] ||
        "Pengguna";

      // 1. Simpan ulasan terlebih dahulu
      const { data: newReview, error: reviewError } = await supabase
        .from("reviews")
        .insert({
          cafe_id: cafeId,
          user_id: user.id,
          reviewer_name: reviewerName,
          rating: numericRating,
          comment: reviewComment.trim(),
        })
        .select("id")
        .single();

      if (reviewError) throw reviewError;

      // 2. Upload foto jika pengguna mengambil foto
      if (capturedPhoto) {
        try {
          await uploadReviewPhoto(
            capturedPhoto,
            cafeId,
            newReview.id
          );
        } catch (photoError: any) {
          console.error("Upload foto gagal:", photoError);

          await loadReviewPhotos();

          Alert.alert(
            "Ulasan tersimpan, foto gagal diunggah",
            `Ulasan kamu berhasil disimpan, tetapi foto gagal diunggah.\n\n${photoError.message}`
          );

          setReviewComment("");
          setReviewRating("5");
          return;
        }
      }

      // 3. Perbarui daftar foto
      setCapturedPhoto(null);
      setReviewComment("");
      setReviewRating("5");

      await loadReviewPhotos();

      Alert.alert(
        "Berhasil!",
        capturedPhoto
          ? "Ulasan dan foto berhasil disimpan."
          : "Ulasan berhasil disimpan."
      );
    } catch (error: any) {
      console.error("Submit review error:", error);
      Alert.alert("Gagal Mengirim Ulasan", error.message);
    } finally {
      setSubmitting(false);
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
      {gambar ? (
        <Image
          source={{ uri: gambar }}
          style={styles.image}
          resizeMode="cover"
        />
      ) : null}

      <View style={styles.content}>
        <Text style={styles.category}>{kategori}</Text>

        <Text style={styles.title}>{nama}</Text>

        <Text style={styles.rating}>⭐ Rating: {rating}</Text>

        {/* Informasi cafe */}
        <View style={styles.infoCard}>
          <Text style={styles.label}>Harga</Text>
          <Text style={styles.value}>{harga}</Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.label}>Jam Buka</Text>
          <Text style={styles.value}>{jamBuka}</Text>
        </View>

        <View style={styles.infoCard}>
          <Text style={styles.label}>Lokasi</Text>
          <Text style={styles.value}>{lokasi}</Text>
        </View>

        <Text style={styles.idText}>ID Tempat: {id}</Text>

        {/* Form ulasan */}
        <View style={styles.photoSection}>
          <Text style={styles.photoTitle}>Tulis Ulasan</Text>

          <Text style={styles.photoDescription}>
            Bagikan pengalamanmu saat mengunjungi cafe ini.
          </Text>

          <Text style={styles.label}>Rating (1-5)</Text>

          <TextInput
            style={styles.input}
            value={reviewRating}
            onChangeText={setReviewRating}
            keyboardType="numeric"
            maxLength={1}
            placeholder="Masukkan rating 1-5"
          />

          <Text style={styles.label}>Komentar</Text>

          <TextInput
            style={[styles.input, styles.commentInput]}
            value={reviewComment}
            onChangeText={setReviewComment}
            placeholder="Ceritakan pengalamanmu di cafe ini..."
            multiline
            textAlignVertical="top"
          />

          {/* Foto sementara */}
          <Text style={styles.label}>Foto Cafe</Text>

          {capturedPhoto ? (
            <View>
              <Image
                source={{ uri: capturedPhoto }}
                style={styles.capturedImage}
                resizeMode="cover"
              />

              <Text style={styles.photoSuccess}>
                ✓ Foto siap diunggah
              </Text>
            </View>
          ) : (
            <View style={styles.emptyPhoto}>
              <Text style={styles.emptyPhotoIcon}>📷</Text>
              <Text style={styles.emptyPhotoText}>
                Belum ada foto yang diambil
              </Text>
            </View>
          )}

          <TouchableOpacity
            style={styles.cameraButton}
            onPress={handleOpenCamera}
            activeOpacity={0.8}
          >
            <Text style={styles.cameraButtonText}>
              📷 Ambil Foto Cafe
            </Text>
          </TouchableOpacity>

          {capturedPhoto ? (
            <TouchableOpacity
              style={styles.removePhotoButton}
              onPress={() => setCapturedPhoto(null)}
            >
              <Text style={styles.removePhotoText}>
                Hapus Foto Sementara
              </Text>
            </TouchableOpacity>
          ) : null}

          <TouchableOpacity
            style={styles.submitButton}
            onPress={handleSubmitReview}
            disabled={submitting}
            activeOpacity={0.8}
          >
            {submitting ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text style={styles.cameraButtonText}>
                Kirim Ulasan dan Foto
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Foto yang sudah tersimpan */}
        <View style={styles.photoSection}>
          <Text style={styles.photoTitle}>Foto Pengunjung</Text>

          {loadingPhotos ? (
            <ActivityIndicator color="#0D9488" />
          ) : reviewPhotos.length === 0 ? (
            <Text style={styles.emptyPhotoText}>
              Belum ada foto pengunjung.
            </Text>
          ) : (
            reviewPhotos.map((photo) => (
              <View key={photo.id} style={styles.savedPhotoCard}>
                <Image
                  source={{ uri: photo.photo_url }}
                  style={styles.savedImage}
                  resizeMode="cover"
                />

                <Text style={styles.uploaderName}>
                  Diunggah oleh: {photo.reviewer_name}
                </Text>

                <Text style={styles.photoDate}>
                  {new Date(photo.created_at).toLocaleDateString("id-ID")}
                </Text>
              </View>
            ))
          )}
        </View>

        {/* Simpan favorit */}
        <TouchableOpacity
          style={styles.saveCloudButton}
          onPress={handleSaveFavorite}
          activeOpacity={0.8}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFFFFF" />
          ) : (
            <Text style={styles.customBackButtonText}>
              ★ Simpan ke Catatanku (Cloud)
            </Text>
          )}
        </TouchableOpacity>

        {/* Kembali */}
        <TouchableOpacity
          style={styles.customBackButton}
          onPress={handleBackNavigation}
          activeOpacity={0.8}
        >
          <Text style={styles.customBackButtonText}>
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
    marginTop: 10,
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
  photoSection: {
    backgroundColor: "#FFFFFF",
    padding: 16,
    marginTop: 20,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  photoTitle: {
    fontSize: 19,
    fontWeight: "bold",
    color: "#0F172A",
    marginBottom: 8,
  },
  photoDescription: {
    fontSize: 13,
    color: "#64748B",
    marginBottom: 14,
  },
  input: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    fontSize: 15,
    color: "#0F172A",
    marginBottom: 8,
  },
  commentInput: {
    height: 110,
  },
  emptyPhoto: {
    height: 150,
    backgroundColor: "#F1F5F9",
    borderRadius: 10,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 14,
  },
  emptyPhotoIcon: {
    fontSize: 35,
    marginBottom: 8,
  },
  emptyPhotoText: {
    color: "#64748B",
    fontSize: 13,
    marginVertical: 8,
  },
  capturedImage: {
    width: "100%",
    height: 220,
    borderRadius: 10,
    marginBottom: 8,
  },
  photoSuccess: {
    color: "#16A34A",
    fontWeight: "600",
    fontSize: 13,
    marginBottom: 12,
  },
  cameraButton: {
    backgroundColor: "#246A59",
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 8,
  },
  cameraButtonText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "bold",
  },
  removePhotoButton: {
    padding: 12,
    alignItems: "center",
  },
  removePhotoText: {
    color: "#DC2626",
    fontSize: 13,
    fontWeight: "600",
  },
  submitButton: {
    backgroundColor: "#0D9488",
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: "center",
    marginTop: 12,
  },
  savedPhotoCard: {
    backgroundColor: "#F8FAFC",
    borderRadius: 10,
    padding: 10,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
  },
  savedImage: {
    width: "100%",
    height: 220,
    borderRadius: 8,
  },
  uploaderName: {
    color: "#0F172A",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 10,
  },
  photoDate: {
    color: "#64748B",
    fontSize: 12,
    marginTop: 4,
  },
  saveCloudButton: {
    backgroundColor: "#0D9488",
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 24,
  },
  customBackButton: {
    backgroundColor: "#246A59",
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: "center",
    marginTop: 12,
  },
  customBackButtonText: {
    color: "#FFFFFF",
    fontSize: 16,
    fontWeight: "bold",
  },
});
