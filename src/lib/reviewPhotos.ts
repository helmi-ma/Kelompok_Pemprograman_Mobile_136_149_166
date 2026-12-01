import { supabase } from "./supabase";
import { decode } from "base64-arraybuffer";
import * as FileSystem from "expo-file-system/legacy";

export async function uploadReviewPhoto(
  photoUri: string,
  cafeId: number,
  reviewId: string
) {
  try {
    // Ambil user yang sedang login
    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError) throw userError;
    if (!user) throw new Error("Silakan login terlebih dahulu.");

    // Baca foto menjadi Base64
    const base64 = await FileSystem.readAsStringAsync(photoUri, {
      encoding: "base64",
    });

    // Konversi Base64 menjadi ArrayBuffer
    const fileData = decode(base64);

    // Buat nama file unik
    const fileName = `${Date.now()}.jpg`;

    // Path: user_id/cafe_id/review_id/file.jpg
    const filePath = `${user.id}/${cafeId}/${reviewId}/${fileName}`;

    // Upload ke Supabase Storage
    const { error: uploadError } = await supabase.storage
      .from("review-photos")
      .upload(filePath, fileData, {
        contentType: "image/jpeg",
        upsert: false,
      });

    if (uploadError) throw uploadError;

    // Ambil URL foto
    const { data: publicUrlData } = supabase.storage
      .from("review-photos")
      .getPublicUrl(filePath);

    const photoUrl = publicUrlData.publicUrl;

    // Simpan metadata ke tabel review_photos
    const { error: insertError } = await supabase
      .from("review_photos")
      .insert({
        review_id: reviewId,
        user_id: user.id,
        photo_url: photoUrl,
        storage_path: filePath,
      });

    if (insertError) {
      // Hapus file jika metadata gagal disimpan
      await supabase.storage
        .from("review-photos")
        .remove([filePath]);

      throw insertError;
    }

    return {
      success: true,
      photoUrl,
      storagePath: filePath,
    };
  } catch (error) {
    console.error("Upload review photo error:", error);
    throw error;
  }
}
