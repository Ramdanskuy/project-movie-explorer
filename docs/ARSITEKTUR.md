# Arsitektur Movie Explorer

Dokumen ini berisi dua hal: susunan yang **sudah berjalan**, dan rancangan **akun Google**. Masuk, keluar, dan hapus akun sudah ada di kode (tahap 2 dan 3), tetapi belum dinyalakan di situs publik. Keputusan produk ada di [PRODUCT.md](../PRODUCT.md), desain tampilan di [DESIGN.md](../DESIGN.md).

Terakhir dicocokkan dengan kode: 29 Desember 2026.

## Gambaran umum

```mermaid
flowchart LR
  B["Browser<br/>daftar, nilai, catatan"] --> N["Next.js di Vercel"]
  N --> T["TMDB<br/>data film dan serial"]
  N --> G["Gemini<br/>asisten, pakai kode"]
  N --> R[("Upstash Redis<br/>nonton bareng dan sinkron")]
  N -. belum dinyalakan .-> A["Google<br/>masuk dengan akun"]
```

Prinsipnya: **daftar milik pengguna tersimpan di perangkatnya**. Server hanya menyimpan salinan kalau pengguna memilih sinkron. Jadi aplikasi tetap bisa dipakai tanpa akun, dan tetap berjalan saat database mati.

## Yang sudah berjalan

### Tempat data disimpan

| Data | Tempat | Masa simpan |
|---|---|---|
| Watchlist, nilai, catatan tontonan | `localStorage` di browser | Sampai dihapus pengguna atau browser |
| Judul yang dilewati, disukai, dan layanan | Cookie, dibaca server saat memilih film | 365 hari, diperpanjang tiap kunjungan |
| Salinan sinkron | Redis, `sinkron:<sidik kunci>` | 180 hari sejak terakhir disinkronkan |
| Penanda akun yang terakhir dipakai | `localStorage` di browser | Sampai pengguna keluar dan menghapus daftarnya dari perangkat |
| Kode sambung | Redis, `sinkron-kode:<sidik kode>` | 10 menit, sekali pakai |
| Ruang nonton bareng | Redis, `bareng:<kode>` | 24 jam |
| Hitungan batas percobaan | Redis, memakai sidik alamat IP | 10 menit sampai 1 jam |
| Data film dari TMDB | Cache Next.js | Jam sampai hari |

### Sinkron

- Satu grup perangkat adalah satu hash di Redis: `f:<id>` film, `s:<id>` serial, `d:<id>` waktu perangkat itu terakhir dipakai, dan `v` nomor versi.
- Kunci grup (acak, 32 byte) hanya ada di cookie `sinkron` yang tidak bisa dibaca JavaScript. Database menyimpan sidiknya saja, kecuali selama 10 menit saat kode sambung berlaku.
- Kunci saja tidak cukup untuk membaca data. Perangkatnya juga harus terdaftar di grup itu.
- Browser mengirim perubahan sejak versi terakhir. Untuk setiap judul, perubahan terbaru yang menang.
- `e` naik saat perangkat lain dikeluarkan. Kode sambung menyimpan nilai ini, jadi kode yang dibuat sebelumnya ikut mati.
- Setiap kiriman menyebut penanda grupnya. Kalau tidak cocok, misalnya dari tab lama setelah masuk dengan akun, kirimannya ditolak supaya daftarnya tidak masuk ke akun yang salah.
- Batas: 10 perangkat dan 5.000 catatan per grup.

### Pengaman

- Semua isi dari browser disaring dan hanya bentuk yang dikenal yang disimpan.
- Per alamat IP: 20 kode sambung per jam, 10 percobaan kode per 10 menit, 100 kali masuk dengan akun per 10 menit (longgar, karena satu Wi-Fi bisa berbagi satu alamat IP), 20 ruang per jam.
- Semua cookie dari server `SameSite=Lax`, dan sinkron hanya menerima JSON, jadi situs lain tidak bisa mengubah data atas nama pengguna.
- Kunci layanan hanya ada di server, lewat environment variable.

## Rancangan: masuk dengan akun Google

**Tujuan:** daftar tetap aman walaupun data browser terhapus atau perangkat berganti.

**Bukan tujuan:** profil publik, pertemanan, dan komentar.

### Keputusan

| Hal | Pilihan | Alasan |
|---|---|---|
| Sifat akun | Opsional | Orang bisa mencoba tanpa mendaftar. |
| Cara masuk | Google saja | Kita tidak menyimpan kata sandi. |
| Data yang diminta | Hanya `openid`, tanpa nama dan email | Cukup nomor `sub`, yang menurut Google unik dan tidak pernah berubah. |
| Database | Tetap Redis | Data selalu dibaca per pengguna. Postgres dipertimbangkan bila ada profil publik atau statistik antar pengguna. |
| Sesi | Cookie `sinkron` yang sudah ada | Tidak perlu sistem sesi kedua. |
| Pustaka | Tidak ada, cukup dua permintaan ke Google | Alurnya pendek, dan hasilnya langsung menjadi anggota grup sinkron. |

### Kunci grup dari akun

```
kunci grup = HMAC-SHA256(ACCOUNT_KEY, "akun:" + sub)   ditulis dalam base64url, 43 karakter
```

Bentuknya sama dengan kunci acak yang sekarang, jadi cookie dan penyimpanannya tidak berubah. Akun yang sama selalu menghasilkan grup yang sama tanpa tabel pengguna. Nomor `sub` tidak disimpan.

### Alur masuk

```mermaid
sequenceDiagram
  participant B as Browser
  participant S as Server
  participant G as Google
  participant R as Redis
  B->>S: GET /api/sync/google
  S->>B: cookie "masuk" (state, PKCE, bahasa), alihkan ke Google
  B->>G: pengguna memilih akun
  G->>B: alihkan ke /api/sync/google/selesai?code&state
  B->>S: code, state, dan cookie "masuk"
  S->>S: cocokkan state
  S->>G: tukar code, PKCE, dan client secret
  G->>S: ID token berisi sub
  S->>S: periksa iss, aud, exp, lalu hitung kunci grup
  S->>R: daftarkan perangkat di grup akun
  S->>B: cookie "sinkron", alihkan ke watchlist
  B->>S: GET /api/sync, membaca penanda grup
  B->>B: bertanya dulu bila daftarnya milik akun lain
  B->>S: POST /api/sync, daftar digabung
```

- Alamatnya di bawah `/api/sync` karena cookie `sinkron` hanya dikirim ke sana.
- Cookie `masuk` berlaku 10 menit, `httpOnly`, dan `SameSite=Lax`. Pencocokan `state` mencegah orang lain memasukkan pengguna ke akun mereka.
- ID token diterima langsung dari Google lewat HTTPS dengan client secret. Untuk keadaan ini, Google menyatakan tanda tangannya tidak wajib diperiksa ulang.
- Perangkat didaftarkan ke grup akun dulu, baru keluar dari grup kode sambung yang lama. Kalau gagal di tengah, sambungan lama masih utuh.
- Bila pengguna membatalkan atau terjadi galat, ia kembali ke watchlist dengan pesan. Daftarnya tidak berubah.

### Daftar yang sudah ada di perangkat

| Keadaan | Yang terjadi |
|---|---|
| Baru pertama kali masuk di perangkat ini | Daftar di perangkat digabung dengan daftar akun |
| Masuk lagi dengan akun yang sama | Digabung |
| Masuk dengan akun lain dari sebelumnya | Ditanya dulu: gabungkan, atau ganti dengan daftar akun ini |
| Keluar | Dipilih: simpan daftar di perangkat ini, atau hapus juga dari sini. Penghapusan dibatalkan bila masih ada perubahan yang belum sampai ke akun |

Baris ketiga dan keempat mencegah daftar seseorang masuk ke akun orang lain di laptop yang dipakai bersama. Untuk mengenalinya, browser menyimpan penanda pendek yang tidak bisa dipakai untuk masuk. Selama pengguna belum menjawab, tidak ada yang dikirim ke akun itu.

### Masa simpan dan perangkat

- Grup akun ditandai field `a` dan tidak punya masa kedaluwarsa. Grup kode sambung tetap 180 hari.
- `d:<id>` diperbarui paling banyak sekali sehari. Perangkat ke-11 menggantikan yang paling lama tidak dipakai. Grup kode sambung tetap menolaknya.
- "Keluarkan perangkat lain" untuk HP yang hilang. HP yang masih masuk ke akun Google-nya bisa masuk lagi, jadi pengguna diberi tahu untuk mengeluarkannya dari Google juga.
- Cookie kedaluwarsa setelah 180 hari tidak dibuka. Pengguna cukup masuk lagi.

### Hapus akun

Menghapus hash grup beserta semua perangkatnya, setelah konfirmasi. Perangkat lain berhenti tersinkron pada kunjungan berikutnya, dan daftar di perangkat masing-masing tetap ada. Permintaannya menyebut penanda grup, supaya tab lama tidak menghapus akun yang baru masuk. Saat cadangan database dibuat di tahap 4, masa simpannya harus ditulis di halaman privasi.

### Halaman privasi dan ketentuan

Isinya di `src/lib/legal.ts`, dalam dua bahasa. Setiap kali data baru disimpan, dikirim ke layanan lain, atau masa simpannya berubah, teks dan `LEGAL_DATE` di sana ikut diubah. Google mewajibkan keduanya untuk aplikasi yang dibuka ke umum, bersama halaman depan yang menjelaskan fungsinya dan domain yang terverifikasi.

### Fondasi di kode sinkron (selesai)

`src/lib/sync-server.ts` mengenali grup akun lewat field `a`, yang dibuat `joinAccount` saat perangkat pertama masuk.

1. `exchange` hanya mengembalikan field `f:` dan `s:`, jadi field lain tidak merusak sinkron.
2. `exchange` tidak memasang masa kedaluwarsa pada grup akun.
3. `leaveGroup` tidak menghapus grup akun. Tanpa ini, keluar dari satu-satunya perangkat berarti kehilangan semua data.
4. `addDevice` mengeluarkan perangkat terlama dari grup akun yang penuh.

### Environment variable baru

| Nama | Isi |
|---|---|
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Dari Google Cloud Console |
| `ACCOUNT_KEY` | 32 byte acak, dibuat sekali. Yang lebih pendek dari 32 karakter ditolak |

Tanpa ketiganya, tombol masuk tidak ditampilkan, seperti fitur opsional lainnya. Laptop dan situs publik memakai nilai yang berbeda.

## Risiko

| Risiko | Akibat | Penanganan |
|---|---|---|
| `ACCOUNT_KEY` hilang atau diganti | Semua akun terputus dari datanya | Salinannya disimpan pemilik di pengelola kata sandi; tidak pernah diganti |
| `ACCOUNT_KEY` bocor | Belum cukup untuk membaca data, karena perangkat harus terdaftar | Tetap diperlakukan sebagai rahasia |
| Akun Google pengguna hilang | Tidak bisa masuk dari perangkat baru | Perangkat yang masih tersambung bisa memakai kode sambung |
| Database penuh (paket gratis 250 MB) | Data baru ditolak | Pantau ukurannya; jangan nyalakan *eviction*, karena akan menghapus data akun |
| Jatah 500 ribu perintah per bulan habis | Sinkron dan nonton bareng berhenti; daftar di perangkat tetap jalan | Nonton bareng paling boros (sekitar 900 per jam per layar), jadi dihemat lebih dulu |
| Database tidak dipakai sekitar 30 hari | Dihapus Upstash pada paket gratis | Hilang risikonya selama ada pemakai rutin |
| Database rusak atau terhapus | Data akun hilang, kecuali yang masih ada di perangkat | Cadangan harian sebelum dibuka untuk umum |

## Tahapan

Setiap tahap diuji dan bisa tayang sendiri.

1. **Fondasi (selesai):** empat perubahan sinkron di atas, tanpa mengubah tampilan.
2. **Masuk dan keluar (kode selesai):** alur Google, penggabungan daftar, dan pertanyaan saat akun berbeda. Google ditiru di `uji/tiruan.mjs`, seperti TMDB dan Gemini. Sudah dicoba dengan akun Google sungguhan di laptop.
3. **Kendali pengguna (kode selesai):** keluarkan perangkat lain, hapus akun, halaman privasi, dan ketentuan layanan. Setelah ini tayang, barulah tombol masuk dinyalakan di situs publik, dengan proyek Google terpisah.
4. **Siap untuk umum:** cadangan database, pemantauan galat, dan nonton bareng yang lebih hemat.

Uji yang wajib ada: `state` salah ditolak, akun yang sama menghasilkan grup yang sama, daftar dua akun tidak tercampur, perangkat terakhir keluar tidak menghapus data akun, perangkat ke-11, hapus akun, dan sinkron kode sambung yang lama tetap berjalan.

Selama masih diuji, tombol masuk cukup dinyalakan di laptop. Mode *Testing* di Google dibatasi 100 pengguna yang didaftarkan. Karena hanya meminta `openid`, verifikasi aplikasi tidak wajib, kecuali kalau nama dan logo ingin tampil di halaman persetujuan Google.

## Belum diputuskan

- **Tempat cadangan database.** Pilihannya fitur cadangan Upstash (perlu dicek apakah tersedia di paket gratis) atau homeserver yang mengambil salinan setiap hari. Artifact GitHub tidak cocok: repositori ini publik, jadi siapa pun yang punya akun GitHub bisa mengunduhnya.
- **Alat pemantau galat.** Dipilih di tahap 4.
- **Dipakai komersial atau tidak.** Bila ya, syarat Vercel, TMDB, dan Gemini harus diperiksa ulang lebih dulu.

## Sumber

- [Google: OpenID Connect](https://developers.google.com/identity/openid-connect/openid-connect) dan [aturan mode Testing](https://support.google.com/cloud/answer/15549945)
- [Google: syarat aplikasi untuk umum](https://developers.google.com/identity/protocols/oauth2/policies)
- [Google: aplikasi yang tidak wajib diverifikasi](https://support.google.com/cloud/answer/13463073)
- [Upstash: harga dan batas](https://upstash.com/pricing/redis), [eviction](https://upstash.com/docs/redis/features/eviction), [database yang tidak dipakai](https://upstash.com/docs/redis/help/faq)
