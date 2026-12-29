# Nongkrongyuk

Nongkrongyuk adalah aplikasi mobile untuk menemukan tempat nongkrong di Malang, menyimpan tempat favorit, dan berbagi ulasan. Aplikasi dibuat dengan Expo, React Native, dan Supabase.

## Alur Aplikasi

Saat aplikasi dibuka, sesi login diperiksa terlebih dahulu. Pengguna yang belum login diarahkan ke halaman Login. Setelah login, peran akun diverifikasi: User masuk ke Beranda, sedangkan Admin masuk ke Dashboard Admin.

```mermaid
flowchart TD
    START([Buka Nongkrongyuk]) --> SESSION{Sesi login aktif?}
    SESSION -- Tidak --> HAS_ACCOUNT{Sudah punya akun?}
    HAS_ACCOUNT -- Ya --> LOGIN[Login]
    HAS_ACCOUNT -- Belum --> REGISTER[Daftar dengan username, email, dan password]
    REGISTER --> REG_RESULT{Registrasi berhasil?}
    REG_RESULT -- Tidak --> REGISTER
    REG_RESULT -- Ya, sesi aktif --> ROLE
    REG_RESULT -- Perlu konfirmasi email --> LOGIN
    LOGIN --> AUTH{Login berhasil?}
    AUTH -- Tidak --> LOGIN
    AUTH -- Ya --> ROLE{Peran akun}
    SESSION -- Ya --> ROLE

    ROLE -- User --> U_HOME
    ROLE -- Admin --> A_HOME

    subgraph USER["KOTAK USER"]
        U_HOME[Beranda: cari dan filter tempat] --> U_DETAIL[Lihat detail tempat]
        U_DETAIL --> U_ACTION{Pilih aktivitas}
        U_ACTION --> U_FAV[Simpan ke Favorit]
        U_ACTION --> U_REVIEW[Kirim rating, ulasan, dan foto]
        U_FAV --> U_MANAGE[Kelola favorit dan jadwal kunjungan]
        U_MANAGE --> U_REMINDER[Terima pengingat kunjungan atau ulasan]
        U_HOME --> U_PROFILE[Buka Profil]
        U_PROFILE --> U_SETTINGS[Atur notifikasi atau lihat informasi akun]
        U_SETTINGS --> U_LOGOUT[Logout]
    end

    subgraph ADMIN["KOTAK ADMIN"]
        A_HOME[Dashboard Admin dan ringkasan data] --> A_MENU{Pilih menu}
        A_MENU --> A_PLACES[Kelola tempat: tambah, edit, dan hapus]
        A_PLACES --> A_PROMO[Kirim notifikasi promosi tempat]
        A_MENU --> A_USERS[Lihat daftar pengguna dan peran]
        A_MENU --> A_REVIEWS[Kelola ulasan: tambah, edit, dan hapus]
        A_HOME --> A_USER_HOME[Buka beranda User]
        A_HOME --> A_PROFILE[Buka Profil]
        A_PROFILE --> A_LOGOUT[Logout]
    end
```

### Kotak User

1. Login atau buat akun baru. Jika konfirmasi email diperlukan, login setelah akun dikonfirmasi.
2. Cari tempat berdasarkan nama/lokasi atau pilih kategori: Kafe, Workspace, Outdoor, dan Rooftop.
3. Buka detail tempat untuk melihat informasi dan ulasan.
4. Simpan tempat ke Favorit, lalu kelola daftar favorit, jadwal kunjungan, dan status kunjungan.
5. Bagikan rating, komentar, serta foto dari kamera atau galeri.
6. Dari Profil, atur notifikasi, lihat informasi akun, atau logout.

### Kotak Admin

1. Login menggunakan akun yang sudah diberi peran Admin.
2. Dashboard menampilkan ringkasan akun, tempat, favorit, dan ulasan.
3. Menu **Tempat** menyediakan pencarian, filter kategori, tambah/edit/hapus tempat, serta pengiriman promosi.
4. Menu **Pengguna** menampilkan daftar akun dan peran dalam mode baca saja.
5. Menu **Ulasan** menyediakan tambah, edit, dan hapus ulasan.
6. Admin dapat membuka beranda User atau Profil. Akses Admin diverifikasi oleh Supabase; akun tanpa hak Admin tidak dapat menggunakan Dashboard Admin.

## Akun Gmail untuk Testing

Ganti placeholder di bawah dengan alamat Gmail akun uji yang sudah terdaftar di Supabase.

<table>
  <tr>
    <td>
      <strong>Kotak Akun User</strong><br />
      Gmail: <code>mii@gmail.com</code><br />
      Password: <code>12345678</code>
    </td>
    <td>
      <strong>Kotak Akun Admin</strong><br />
      Gmail: <code>admin@gmail.com</code><br />
      Password: <code>admin1234</code>
    </td>
  </tr>
</table>

Isi placeholder password dengan password akun uji yang aman dibagikan. Jangan gunakan password pribadi atau kredensial produksi.

## Menjalankan Proyek

1. Pasang dependensi:

   ```bash
   npm install
   ```

2. Buat file `.env` di direktori utama dan isi konfigurasi proyek Supabase:

   ```env
   EXPO_PUBLIC_SUPABASE_URL=URL_PROYEK_SUPABASE
   EXPO_PUBLIC_SUPABASE_ANON_KEY=ANON_KEY_SUPABASE
   ```

3. Jalankan aplikasi:

   ```bash
   npx expo start
   ```

Ikuti petunjuk di terminal untuk membuka aplikasi di perangkat atau emulator. Fitur data, autentikasi, dan dashboard memerlukan konfigurasi Supabase yang sesuai.
