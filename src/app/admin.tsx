import { File } from "expo-file-system";
import * as ImagePicker from "expo-image-picker";
import { Image } from "react-native";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useState, useRef } from "react";
import {
  ActivityIndicator,
  Alert,
  AppState,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabase";
import CafePromotion from "@/components/CafePromotion";

const bucket = "ny-cafe-photos";
const limit = 5 * 1024 * 1024;
type LocalPhoto = {
  uri: string;
  bytes: ArrayBuffer;
  ext: string;
  url?: string;
};
function photoType(bytes: ArrayBuffer) {
  const b = new Uint8Array(bytes);
  if (b.length < 12 || b.length > limit)
    throw new Error("Pilih gambar berukuran maksimal 5 MB.");
  if (b[0] === 255 && b[1] === 216 && b[2] === 255) return "jpeg";
  if ([137, 80, 78, 71, 13, 10, 26, 10].every((x, i) => b[i] === x))
    return "png";
  if (
    String.fromCharCode(...b.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...b.slice(8, 12)) === "WEBP"
  )
    return "webp";
  throw new Error("Pilih foto JPG, PNG atau WebP.");
}
async function uploadPlace(photo: LocalPhoto) {
  if (photo.url) return photo.url;
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();
  if (error || !user) throw new Error("Silakan login kembali.");
  const path =
    user.id +
    "/" +
    Date.now() +
    "-" +
    Math.random().toString(36).slice(2) +
    "." +
    photo.ext;
  const storage = supabase.storage.from(bucket);
  const result = await storage.upload(path, photo.bytes, {
    contentType: "image/" + photo.ext,
    upsert: false,
  });
  if (result.error)
    throw new Error(
      "Upload gagal. Periksa koneksi, akses Admin dan SQL Storage. " +
        result.error.message,
    );
  photo.url = storage.getPublicUrl(path).data.publicUrl;
  return photo.url;
}
function Preview({ uri }: { uri: string }) {
  const [failed, setFailed] = useState(false);
  if (!uri) return null;
  if (failed)
    return (
      <Text style={{ color: "#922f39" }}>
        Pratinjau tidak tersedia. Periksa gambar sebelum menyimpan.
      </Text>
    );
  return (
    <Image
      source={{ uri }}
      accessibilityLabel="Pratinjau foto tempat"
      onError={() => setFailed(true)}
      style={{
        width: "100%",
        height: 170,
        borderRadius: 12,
        backgroundColor: "#eef4f1",
      }}
    />
  );
}

const tabs = { places: "Tempat", users: "Pengguna", reviews: "Ulasan" };
type Tab = keyof typeof tabs;
const metrics = {
  accounts: "Akun",
  cafes: "Tempat",
  spots: "Favorit",
  reviews: "Ulasan",
};
type Stats = Record<keyof typeof metrics, number>;
const fields = {
  nama: "Nama tempat",
  kategori: "Kategori",
  lokasi: "Lokasi",
  harga: "Harga",
  jam_buka: "Jam buka",
  rating: "Rating (0–5)",
  gambar: "URL gambar HTTPS (opsional)",
};
type Form = Record<keyof typeof fields, string>;
type Row = Partial<Form> & {
  id?: number | string;
  role?: string;
  joined?: string;
  comment?: string;
  reviewer_name?: string;
  photos?: string[];
  email?: string;
  cafe_id?: number;
};
const keys = Object.keys(fields) as (keyof Form)[];
function Button({
  title,
  press,
  danger = false,
  disabled = false,
}: {
  title: string;
  press: () => void;
  danger?: boolean;
  disabled?: boolean;
}) {
  return (
    <TouchableOpacity
      accessibilityRole="button"
      disabled={disabled}
      style={[
        s.button,
        danger && { backgroundColor: "#922f39" },
        disabled && { opacity: 0.45 },
      ]}
      onPress={press}
    >
      <Text style={s.white}>{title}</Text>
    </TouchableOpacity>
  );
}
export default function Admin() {
  const { user } = useAuth();
  return user ? <Dashboard key={user.id} /> : null;
}
function issue(where: string, e: unknown) {
  const { code, message } = (e ?? {}) as { code?: string; message?: string };
  const info =
    code === "TIMEOUT"
      ? "Batas 10 detik tercapai. Coba lagi atau periksa koneksi."
      : code === "PGRST202" || code === "42883"
        ? "Fungsi tidak ditemukan. Periksa project .env dan jalankan SQL perbaikan."
        : code === "42P01" || code === "42703"
          ? "Tabel atau kolom tidak sesuai. " + message
          : code === "42501"
            ? "Periksa hak akses Admin."
            : code === "PGRST301" || code === "PGRST303"
              ? "Sesi tidak valid. Login kembali."
              : message || "Periksa koneksi ke Supabase.";
  return where + " [" + (code || "NETWORK") + "] " + info.slice(0, 230);
}
function homeRequest(
  term: string,
  category: string,
  page: number,
  ctl: AbortController,
) {
  // Sama seperti beranda, ambil kolom asli agar form edit tidak berisi nilai pengganti.
  let req = supabase
    .from("cafes")
    .select("id,nama,kategori,lokasi,harga,jam_buka,rating,gambar");
  if (term.trim()) {
    const value = JSON.stringify(
      "%" + term.trim().replace(/[\\%_]/g, "\\$&") + "%",
    );
    req = req.or("nama.ilike." + value + ",lokasi.ilike." + value);
  }
  if (category !== "Semua") req = req.eq("kategori", category);
  return req
    .order("id", { ascending: true })
    .range(page * 10, page * 10 + 10)
    .abortSignal(ctl.signal);
}

async function timedRPC(
  name: string,
  args: Record<string, unknown>,
  ctl: AbortController,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    const limit = new Promise<never>((_, reject) => {
      timer = setTimeout(() => {
        reject({ code: "TIMEOUT" });
        ctl.abort();
      }, 10000);
    });
    const request =
      name === "cafes"
        ? homeRequest(
            String(args.term),
            String(args.category),
            Number(args.pg),
            ctl,
          )
        : supabase.rpc(name, args).abortSignal(ctl.signal);
    const result = await Promise.race([request, limit]);
    if (result.error) throw result.error;
    if (result.data == null) throw { code: "EMPTY", message: "Respons kosong" };
    return result.data;
  } finally {
    clearTimeout(timer);
  }
}

async function mutateReview(action: "add" | "edit" | "delete", row: Row) {
  const { error } = await supabase.rpc("ny_review_write", {
    action_name: action,
    review_key: row.id ? String(row.id) : null,
    place_id: row.cafe_id ?? null,
    stars: Number(row.rating || 0),
    body: row.comment?.trim() ?? "",
  });
  if (error) throw error;
  return action === "delete" ? "Ulasan dihapus." : "Ulasan tersimpan.";
}
function ReviewForm({
  row,
  close,
  done,
}: {
  row: Row;
  close: () => void;
  done: () => void;
}) {
  const [v, set] = useState<Row>(row);
  const [term, search] = useState("");
  const [options, results] = useState<Row[]>([]);
  const [working, lock] = useState(false);
  const [notice, note] = useState("");
  const [pg, page] = useState(0);
  const waiting = useRef(false);
  async function lookup(n: number) {
    lock(true);
    note("");
    results([]);
    try {
      const data = await timedRPC(
        "ny_records",
        {
          kind: "lookup",
          term,
          pg: n,
        },
        new AbortController(),
      );
      results(data);
      page(n);
      if (!data.length) note("Tempat tidak ditemukan.");
    } catch (e) {
      note(issue("ny_records · lookup", e));
    } finally {
      lock(false);
    }
  }
  async function commit() {
    if (waiting.current) return;
    if (!v.cafe_id || !v.comment?.trim() || !v.rating)
      return Alert.alert("Pilih tempat, rating dan isi komentar.");
    waiting.current = true;
    lock(true);
    try {
      const msg = await mutateReview(v.id ? "edit" : "add", v);
      done();
      Alert.alert("Berhasil", msg);
    } catch (e) {
      Alert.alert("Gagal menyimpan", (e as Error).message);
    } finally {
      waiting.current = false;
      lock(false);
    }
  }
  return (
    <View style={s.box}>
      <Text style={s.title}>{v.id ? "Edit" : "Tambah"} ulasan</Text>
      <>
        <Text style={s.label}>Tempat</Text>
        {v.cafe_id ? (
          <>
            <Text style={s.title}>{v.nama}</Text>
            {!v.id && (
              <Button
                title="Ganti tempat"
                disabled={working}
                press={() => set({ ...v, cafe_id: undefined })}
              />
            )}
          </>
        ) : (
          <>
            <TextInput
              style={s.input}
              value={term}
              editable={!working}
              placeholder="Nama atau lokasi"
              onChangeText={(t) => {
                search(t);
                results([]);
                note("");
              }}
            />
            <Button
              title="Cari tempat"
              disabled={working}
              press={() => lookup(0)}
            />
            {!!notice && <Text>{notice}</Text>}
            {options.slice(0, 20).map((o) => (
              <TouchableOpacity
                key={o.id}
                disabled={working}
                style={s.tab}
                onPress={() =>
                  set({ ...v, cafe_id: Number(o.id), nama: o.nama })
                }
              >
                <Text style={s.label}>{o.nama}</Text>
                <Text>{o.lokasi}</Text>
              </TouchableOpacity>
            ))}
            <View style={s.line}>
              {pg > 0 && options.length > 0 && (
                <Button
                  title="Kembali"
                  disabled={working}
                  press={() => lookup(pg - 1)}
                />
              )}
              {options.length > 20 && (
                <Button
                  title="Lanjut"
                  disabled={working}
                  press={() => lookup(pg + 1)}
                />
              )}
            </View>
          </>
        )}
        <Text style={s.label}>Rating · {v.rating || "Pilih bintang"}</Text>
        <View style={s.line}>
          {[1, 2, 3, 4, 5].map((n) => (
            <TouchableOpacity
              accessibilityLabel={n + " bintang"}
              key={n}
              disabled={working}
              onPress={() => set({ ...v, rating: String(n) })}
            >
              <Text
                style={{
                  fontSize: 32,
                  color: Number(v.rating) >= n ? "#A86600" : "#a9b8b4",
                }}
              >
                ★
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        <Text style={s.label}>Komentar</Text>
        <TextInput
          multiline
          maxLength={2000}
          style={[s.input, { minHeight: 100 }]}
          editable={!working}
          value={v.comment ?? ""}
          onChangeText={(comment) => set({ ...v, comment })}
        />
        <Text>
          {v.id
            ? "Penulis dan foto dipertahankan. Perubahan ditandai “diedit Admin”."
            : "Ulasan diterbitkan atas nama Admin."}
        </Text>
      </>
      <View style={s.line}>
        <Button
          disabled={working}
          title={working ? "Memproses…" : "Simpan"}
          press={commit}
        />
        <Button disabled={working} title="Batal" press={close} />
      </View>
    </View>
  );
}
function Dashboard() {
  const [record, show] = useState<Row>();
  const form = (r: Row) => {
    show(r);
    scroll.current?.scrollTo({ y: 0 });
  };
  const [category, categorySet] = useState("Semua");
  const [allowed, allow] = useState(false);
  const [viewport, setViewport] = useState(0);
  const [focused, setFocused] = useState(false);
  const [query, setQuery] = useState("");
  const [tab, choose] = useState<Tab>("places"),
    [page, go] = useState(0),
    [tick, refresh] = useState(0);
  const size = tab === "places" ? 10 : 20;
  const label =
    tab === "places" ? "tempat" : tab === "users" ? "pengguna" : "ulasan";
  const hint =
    tab === "places"
      ? "Nama, lokasi, kategori"
      : tab === "users"
        ? "Username atau email"
        : "Tempat, penulis atau komentar";

  const [stats, summary] = useState<Stats>(),
    [rows, list] = useState<Row[]>([]),
    [error, fail] = useState("");
  const [draft, edit] = useState<Form>(),
    [cid, select] = useState<Row["id"]>(),
    [busy, setBusy] = useState(false);
  const saving = useRef(false);
  const scroll = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [loading, setLoading] = useState(true);
  const [summaryError, warn] = useState("");
  const [version, bump] = useState(0);
  const [promotionCafe, setPromotionCafe] = useState<string>();
  const reload = () => {
    refresh((x) => x + 1);
    bump((x) => x + 1);
  };
  useFocusEffect(
    useCallback(() => {
      const sub = AppState.addEventListener("change", (state) => {
        if (state === "active") {
          refresh((x) => x + 1);
          bump((x) => x + 1);
        }
      });
      return () => sub.remove();
    }, []),
  );
  useFocusEffect(
    useCallback(() => {
      const ctl = new AbortController();
      let live = true;
      warn("");
      void timedRPC("ny_admin_summary", {}, ctl)
        .then((data) => {
          if (live) {
            summary(data);
            allow(true);
          }
        })
        .catch(async (e) => {
          if (!live) return;
          if (e?.code === "42501") {
            allow(false);
            router.replace("/?browse=1");
            return;
          }
          try {
            const ok = await timedRPC("ny_is_admin", {}, ctl);
            if (!live) return;
            allow(ok === true);
            if (ok !== true) {
              router.replace("/?browse=1");
              return;
            }
          } catch {
            if (!live) return;
            allow(false);
          }
          summary(undefined);
          warn(issue("ny_admin_summary", e));
        });
      return () => {
        live = false;
        ctl.abort();
      };
    }, [version]),
  );
  useFocusEffect(
    useCallback(() => {
      let live = true;
      const ctl = new AbortController();
      // Pertahankan tinggi daftar selama pencarian berlangsung.
      setLoading(true);
      fail("");
      const fn = tab === "places" ? "cafes" : "ny_records";
      const args =
        tab === "places"
          ? { term: query, category, pg: page }
          : { kind: tab, term: query.trim(), pg: page };
      const timer = setTimeout(
        () => {
          void timedRPC(fn, args, ctl)
            .then((data) => {
              if (!live) return;
              if (!Array.isArray(data))
                throw {
                  code: "FORMAT",
                  message: "Respons daftar tidak sesuai.",
                };
              if (page > 0 && !data.length) {
                go(0);
                return;
              }
              list(data);
              setLoading(false);
            })
            .catch((e) => {
              if (!live) return;
              if (e?.code === "42501") {
                Alert.alert("Akses ditolak", issue(fn, e));
                summary(undefined);
                list([]);
                router.replace("/?browse=1");
                return;
              }
              list([]);
              fail(issue(fn + " · " + label, e));
              setLoading(false);
            });
        },
        query.trim() ? 300 : 0,
      );
      return () => {
        clearTimeout(timer);
        live = false;
        ctl.abort();
      };
    }, [tab, page, tick, query, label, category]),
  );
  function search(value: string) {
    setQuery(value);
    if (!value) categorySet("Semua");
    go(0);
    refresh((x) => x + 1);
  }
  const [photo, setPhoto] = useState<LocalPhoto>();
  async function pick(source: "file" | "gallery") {
    if (busy) return;
    setBusy(true);
    try {
      let file: File;
      if (source === "gallery") {
        const chosen = await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ["images"],
          quality: 0.85,
        });
        if (chosen.canceled) return;
        file = new File(chosen.assets[0].uri);
      } else {
        const chosen = await File.pickFileAsync({
          mimeTypes: ["image/jpeg", "image/png", "image/webp"],
        });
        if (chosen.canceled) return;
        file = chosen.result;
      }
      if (file.size > limit) throw new Error("Ukuran maksimal 5 MB.");
      const bytes = await file.arrayBuffer();
      setPhoto({ uri: file.uri, bytes, ext: photoType(bytes) });
    } catch (e) {
      Alert.alert(
        "Foto tidak dapat dibuka",
        e instanceof Error ? e.message : "Coba pilih dari galeri.",
      );
    } finally {
      setBusy(false);
    }
  }
  function open(row: Row = {}) {
    setPhoto(undefined);
    select(row.id);
    const form = {} as Form;
    keys.forEach((k) => (form[k] = String(row[k] ?? "")));
    if (!row.id) form.kategori = "Kafe";
    edit(form);
    scroll.current?.scrollTo({ y: 0 });
  }
  async function save(op: "delete" | "edit" | "add", id?: Row["id"]) {
    if (saving.current) return;
    const writing = op === "add" || op === "edit";
    if (
      writing &&
      draft &&
      (keys.some((k) => k !== "gambar" && !draft[k].trim()) ||
        !/^([0-4]([.,]\d+)?|5([.,]0+)?)$/.test(draft.rating.trim()) ||
        (!photo &&
          draft.gambar.trim() &&
          !/^https:\/\/\S+$/i.test(draft.gambar.trim())))
    ) {
      Alert.alert(
        "Periksa isian",
        "Isi semua kolom wajib, rating 0–5 dan gunakan HTTPS untuk gambar.",
      );
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const payload =
        writing && draft
          ? {
              ...Object.fromEntries(keys.map((k) => [k, draft[k].trim()])),
              gambar: photo ? await uploadPlace(photo) : draft.gambar.trim(),
              rating: Number(draft.rating.replace(",", ".")),
            }
          : {};
      const res = await supabase.rpc("ny_manage_cafe", {
        op,
        cid: id ?? null,
        payload,
      });
      if (res.error) {
        if (res.error.code === "42501") {
          setPhoto(undefined);
          edit(undefined);
          router.replace("/?browse=1");
          return;
        }
        throw res.error;
      }
      setPhoto(undefined);
      edit(undefined);
      if (op === "add") {
        search("");
        bump((x) => x + 1);
      } else reload();
      Alert.alert("Berhasil", writing ? "Tempat tersimpan." : "Data dihapus.");
    } catch (e) {
      Alert.alert(
        "Tidak dapat memproses",
        (e as { message?: string })?.message ||
          "Periksa koneksi lalu muat ulang.",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }
  function remove(r: Row) {
    if (tab === "users") return;
    const name = tab === "reviews" ? r.nama + " · " + r.comment : r.nama;
    Alert.alert(
      "Hapus " + label + "?",
      name +
        "\nTindakan ini permanen." +
        (tab === "reviews" ? " Referensi foto ikut dihapus." : ""),
      [
        { text: "Batal", style: "cancel" },
        {
          text: "Hapus",
          style: "destructive",
          onPress: async () => {
            if (tab === "places") return save("delete", r.id);
            if (saving.current) return;
            saving.current = true;
            setBusy(true);
            try {
              const msg = await mutateReview("delete", r);
              reload();
              Alert.alert("Berhasil", msg);
            } catch (e) {
              Alert.alert("Gagal menghapus", (e as Error).message);
            } finally {
              saving.current = false;
              setBusy(false);
            }
          },
        },
      ],
    );
  }
  return (
    <SafeAreaView style={s.root}>
      <ScrollView
        ref={scroll}
        onLayout={(event) => setViewport(event.nativeEvent.layout.height)}
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
      >
        {allowed && (
          <View style={s.hero}>
            <Text style={s.brand}>NONGKRONGYUK / ADMIN</Text>
            <Text style={s.heading}>
              {draft
                ? cid
                  ? "Edit tempat"
                  : "Tambah tempat"
                : "Dashboard Admin"}
            </Text>
            {!record && !draft && (
              <View style={s.line}>
                <Button title="Profil" press={() => router.push("/profile")} />
                <Button
                  title="Buka beranda"
                  press={() => router.push("/?browse=1")}
                />
              </View>
            )}
          </View>
        )}
        {!allowed ? (
          <View style={s.box}>
            {summaryError ? (
              <>
                <Text selectable>{summaryError}</Text>
                <Button title="Coba lagi" press={reload} />
              </>
            ) : (
              <>
                <ActivityIndicator color="#246A59" />
                <Text>Memeriksa akses Admin…</Text>
              </>
            )}
            <Button
              title="Ke beranda"
              press={() => router.replace("/?browse=1")}
            />
          </View>
        ) : record && tab === "reviews" ? (
          <ReviewForm
            row={record}
            close={() => show(undefined)}
            done={() => {
              show(undefined);
              if (!record.id) {
                search("");
                bump((x) => x + 1);
              } else reload();
            }}
          />
        ) : draft ? (
          <View style={s.box}>
            {keys
              .filter((k) => k !== "gambar")
              .map((k) => (
                <View key={k}>
                  <Text style={s.label}>{fields[k]}</Text>
                  <TextInput
                    editable={!busy}
                    style={s.input}
                    value={draft[k]}
                    autoCapitalize="sentences"
                    keyboardType={k === "rating" ? "decimal-pad" : "default"}
                    onChangeText={(v) => edit({ ...draft, [k]: v })}
                  />
                  {k === "kategori" && (
                    <View style={s.line}>
                      {["Kafe", "Workspace", "Outdoor", "Rooftop"].map((v) => (
                        <TouchableOpacity
                          key={v}
                          onPress={() => edit({ ...draft, kategori: v })}
                        >
                          <Text style={s.label}>{v}</Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              ))}
            <Text style={s.label}>Foto tempat (opsional)</Text>
            <Text>
              Tempel URL HTTPS atau pilih JPG, PNG, atau WebP hingga 5 MB.
            </Text>
            {!photo && (
              <TextInput
                style={s.input}
                editable={!busy}
                autoCorrect={false}
                autoCapitalize="none"
                keyboardType="url"
                placeholder="https://contoh.com/foto.jpg"
                accessibilityLabel="URL foto tempat"
                value={draft.gambar}
                onChangeText={(gambar) => edit({ ...draft, gambar })}
              />
            )}
            <View style={s.line}>
              <Button
                disabled={busy}
                title="Galeri"
                press={() => pick("gallery")}
              />
              <Button
                disabled={busy}
                title="Pilih file"
                press={() => pick("file")}
              />
              {photo && (
                <Button
                  disabled={busy}
                  title="Kembali ke URL"
                  press={() => setPhoto(undefined)}
                />
              )}
            </View>
            <Preview
              key={photo?.uri ?? draft.gambar}
              uri={
                photo?.uri ??
                (/^https:\/\/\S+$/i.test(draft.gambar.trim())
                  ? draft.gambar.trim()
                  : "")
              }
            />
            {photo || draft.gambar ? (
              <TouchableOpacity
                disabled={busy}
                onPress={() => {
                  setPhoto(undefined);
                  edit({ ...draft, gambar: "" });
                }}
              >
                <Text style={{ color: "#922f39", paddingVertical: 10 }}>
                  Kosongkan foto
                </Text>
              </TouchableOpacity>
            ) : null}
            <View style={s.line}>
              <Button
                disabled={busy}
                title={busy ? "Memproses…" : "Simpan"}
                press={() => save(cid ? "edit" : "add", cid)}
              />
              <Button
                disabled={busy}
                title="Batal"
                press={() => {
                  setPhoto(undefined);
                  edit(undefined);
                }}
              />
            </View>
          </View>
        ) : (
          <>
            <View style={s.line}>
              {!!summaryError && <Text selectable>{summaryError}</Text>}
              {(Object.keys(metrics) as (keyof Stats)[]).map((k) => (
                <View key={k} style={s.tile}>
                  <Text style={s.big}>{stats?.[k] ?? "—"}</Text>
                  <Text>{metrics[k]}</Text>
                </View>
              ))}
            </View>
            <View style={s.line}>
              {(Object.keys(tabs) as Tab[]).map((k) => (
                <TouchableOpacity
                  key={k}
                  style={[s.tab, tab === k && { backgroundColor: "#c7ebdd" }]}
                  onPress={() => {
                    if (k !== tab) {
                      list([]);
                      categorySet("Semua");
                      setQuery("");
                    }
                    choose(k);
                    go(0);
                  }}
                >
                  <Text style={s.label}>{tabs[k]}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <View
              style={{
                gap: 14,
                minHeight: focused || query || loading ? viewport : undefined,
              }}
            >
              <View style={s.box}>
                <Text style={s.label}>Cari {label}</Text>
                <View style={[s.line, { flexWrap: "nowrap" }]}>
                  <TextInput
                    onFocus={() => setFocused(true)}
                    onBlur={() => setFocused(false)}
                    accessibilityLabel={
                      tab === "places" ? "Cari nama tempat atau lokasi" : hint
                    }
                    placeholder={
                      tab === "places" ? "Contoh: kafe atau Lowokwaru" : hint
                    }
                    placeholderTextColor="#727A7C"
                    value={query}
                    onChangeText={(v) => {
                      setQuery(v);
                      go(0);
                    }}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="search"
                    maxLength={100}
                    style={[s.input, { flex: 1, color: "#153a30" }]}
                  />
                  <View style={{ width: 22 }}>
                    {loading && <ActivityIndicator color="#246A59" />}
                  </View>
                  <View style={{ width: 22 }}>
                    {!!query && (
                      <TouchableOpacity
                        accessibilityLabel="Hapus kata pencarian"
                        hitSlop={8}
                        onPress={() => {
                          setQuery("");
                          go(0);
                        }}
                      >
                        <Text style={s.title}>✕</Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
                {tab === "places" && (
                  <ScrollView
                    horizontal
                    showsHorizontalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                    contentContainerStyle={{ gap: 8 }}
                  >
                    {["Semua", "Kafe", "Workspace", "Outdoor", "Rooftop"].map(
                      (c) => (
                        <TouchableOpacity
                          key={c}
                          onPress={() => {
                            categorySet(c);
                            go(0);
                          }}
                          style={{
                            backgroundColor:
                              category === c ? "#246A59" : "#edf5f1",
                            borderRadius: 22,
                            paddingVertical: 10,
                            paddingHorizontal: 15,
                          }}
                        >
                          <Text
                            style={{
                              color: category === c ? "white" : "#164d40",
                              fontWeight: "600",
                            }}
                          >
                            {c}
                          </Text>
                        </TouchableOpacity>
                      ),
                    )}
                  </ScrollView>
                )}
              </View>
              <View style={s.line}>
                {tab === "users" ? (
                  <Text style={s.label}>Hanya baca</Text>
                ) : (
                  <Button
                    title={"+ Tambah " + label}
                    disabled={busy || !!error}
                    press={() => (tab === "places" ? open() : form({}))}
                  />
                )}
                <Button title="Muat ulang" press={reload} />
              </View>
              {error && (
                <View style={s.box}>
                  <Text selectable>{error}</Text>
                  <Button title="Coba lagi" press={reload} />
                </View>
              )}
              {!loading && !error && !rows.length && (
                <Text>
                  {query
                    ? "Data tidak ditemukan. Coba kata lain atau hapus filter."
                    : "Belum ada data."}
                </Text>
              )}
              <View
                style={{ gap: 14, opacity: loading ? 0.45 : 1 }}
                pointerEvents={loading ? "none" : "auto"}
                accessibilityElementsHidden={loading}
                importantForAccessibility={
                  loading ? "no-hide-descendants" : "auto"
                }
              >
                {rows.slice(0, size).map((r, i) => (
                  <View key={String(r.id ?? i)} style={s.box}>
                    <Text style={s.title}>
                      {r.nama ||
                        (tab === "users" ? "Pengguna" : "Tempat tanpa nama")}
                    </Text>
                    {tab === "places" ? (
                      <>
                        <Text>
                          {r.kategori} · {r.lokasi}
                        </Text>
                        <Text>{r.jam_buka}</Text>
                        <Text>
                          {r.harga} · ★ {r.rating}
                        </Text>
                        <View style={s.line}>
                          <Button title="Edit" press={() => open(r)} />
                          <Button
                            danger
                            title="Hapus"
                            disabled={busy}
                            press={() => remove(r)}
                          />
                          <Button
                            title="Promosi"
                            disabled={busy}
                            press={() => setPromotionCafe(r.nama || "Tempat")}
                          />
                        </View>
                      </>
                    ) : (
                      <>
                        {tab === "users" ? (
                          <>
                            <Text selectable>{r.email}</Text>
                            <Text>
                              {r.role} · Bergabung{" "}
                              {new Date(r.joined!).toLocaleDateString("id-ID")}
                            </Text>
                          </>
                        ) : (
                          <>
                            <Text>
                              {r.reviewer_name} · ★ {r.rating}
                            </Text>
                            <Text>{r.comment}</Text>
                            {r.photos?.map((uri, i) => (
                              <Preview key={i} uri={uri} />
                            ))}
                          </>
                        )}
                        {tab === "reviews" && (
                          <View style={s.line}>
                            <Button
                              title="Edit"
                              disabled={busy}
                              press={() => form(r)}
                            />
                            <Button
                              title="Hapus"
                              danger
                              disabled={busy}
                              press={() => remove(r)}
                            />
                          </View>
                        )}
                      </>
                    )}
                  </View>
                ))}
              </View>
              <View style={s.line}>
                <Button
                  title="Kembali"
                  disabled={!page || loading}
                  press={() => go(page - 1)}
                />
                <Text>Hal. {page + 1}</Text>
                <Button
                  title="Lanjut"
                  disabled={loading || rows.length <= size}
                  press={() => go(page + 1)}
                />
              </View>
            </View>
          </>
        )}
      </ScrollView>
      <CafePromotion
        cafeName={promotionCafe ?? ""}
        visible={Boolean(promotionCafe)}
        onClose={() => setPromotionCafe(undefined)}
      />
    </SafeAreaView>
  );
}
const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#f1f6f3" },
  body: { padding: 18, gap: 14, paddingBottom: 44 },
  hero: { backgroundColor: "#113e34", borderRadius: 22, padding: 20, gap: 14 },
  brand: {
    fontSize: 11,
    letterSpacing: 2,
    color: "#bde9cc",
    fontWeight: "700",
  },
  heading: { fontWeight: "800", fontSize: 26, color: "white" },
  line: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 10,
  },
  tile: {
    width: "48%",
    flexGrow: 1,
    borderRadius: 16,
    padding: 16,
    backgroundColor: "white",
  },
  big: { fontSize: 26, fontWeight: "800", color: "#195e4d" },
  button: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: "#246a59",
    borderRadius: 12,
  },
  white: { fontWeight: "700", color: "white" },
  box: { backgroundColor: "white", padding: 18, borderRadius: 18, gap: 10 },
  label: { fontWeight: "700", color: "#174939" },
  input: {
    borderRadius: 10,
    borderColor: "#bbd1c9",
    borderWidth: 1,
    padding: 12,
    marginVertical: 8,
  },
  tab: {
    flexGrow: 1,
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: 12,
    backgroundColor: "white",
  },
  title: { fontSize: 18, color: "#153a30", fontWeight: "700" },
});
