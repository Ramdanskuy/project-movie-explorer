# Movie Explorer

Bingung mau nonton apa malam ini? Pilih waktu yang kamu punya, suasana, dan layanan langgananmu. Movie Explorer memberi saran film yang cocok, lengkap dengan jam selesainya.

**[Buka situs](https://project-movie-explorer.vercel.app)**

[![Uji otomatis](https://github.com/Ramdanskuy/project-movie-explorer/actions/workflows/uji.yml/badge.svg)](https://github.com/Ramdanskuy/project-movie-explorer/actions/workflows/uji.yml)

![Halaman Malam ini di Movie Explorer](docs/cover.webp)

## Fitur

### Memilih tontonan

- **Malam ini:** satu saran film dengan jam mulai dan jam selesai, disaring menurut durasi, suasana, dan layanan streaming di Indonesia. Film yang sudah ditonton atau ditandai "Tidak tertarik" dilewati.
- **Serial TV:** pilih punya waktu 1, 2, atau 3 jam, lalu lihat cukup untuk berapa episode. Episode terakhirmu diingat, dan serial yang sudah habis ditonton muncul lagi begitu ada episode baru.
- **Sesuai selera:** nilai tontonanmu dengan Suka, Biasa, atau Kurang suka. Saran berikutnya mendahulukan yang mirip, lengkap dengan alasannya.

### Menjelajah

- **Pencarian** judul dan nama orang, tren, populer, rating tertinggi, terbaru, segera tayang, dan filter genre.
- **Detail film:** sinopsis, pemeran, tempat menonton, trailer, dan film serupa.
- **Aktor dan sutradara:** lihat karya mereka dan mana yang bisa ditonton malam ini.

### Menyimpan

- **Watchlist:** film yang mau dan sudah ditonton, tersimpan di perangkat tanpa akun.
- **Catatan tontonan:** film dan episode yang ditonton tiap bulan, total jam, dan genre terbanyak.
- **Sinkron HP dan laptop** (opsional): buat kode di satu perangkat, masukkan di perangkat lain. Tanpa akun.
- **Masuk dengan Google** (opsional): daftar tetap ada walaupun ganti perangkat. Hanya meminta nomor akun, tanpa nama dan email. Akunnya bisa dihapus dari halaman Watchlist.

### Bareng teman dan AI

- **Nonton bareng** (opsional): kirim satu tautan, tiap teman menandai film atau serial yang mau ditonton, lalu suara terbanyak jadi pilihan bersama. Selera semua peserta bisa digabungkan.
- **Asisten AI** (opsional): tulis keinginan dengan kalimat biasa, lalu dapat tiga film beserta alasannya. Hanya untuk orang yang diberi kode.

Aplikasi tersedia dalam bahasa Indonesia dan Inggris, punya tema terang dan gelap, dan bisa dipasang di HP: pilih "Instal aplikasi" di menu Chrome (Android) atau Bagikan > "Tambahkan ke Layar Utama" di Safari (iPhone). Tetap butuh internet.

## Teknologi

| Bagian | Yang dipakai |
|---|---|
| Aplikasi | Next.js 16, React 19, TypeScript |
| Tampilan | Tailwind CSS 4, ikon Lucide |
| Data film | TMDB API, data streaming dari JustWatch |
| Fitur opsional | Gemini API (asisten), Upstash Redis (nonton bareng dan sinkron), Google (masuk) |
| Uji dan deploy | GitHub Actions, Vercel |

## Menjalankan di komputer sendiri

Butuh Node.js 20.9 atau lebih baru dan akun [TMDB](https://www.themoviedb.org).

1. Ambil kodenya dan pasang dependensi:

   ```bash
   git clone https://github.com/Ramdanskuy/project-movie-explorer.git
   cd project-movie-explorer
   npm install
   ```

2. Salin `.env.example` menjadi `.env.local`, lalu isi `TMDB_TOKEN` dengan **API Read Access Token** dari [pengaturan API TMDB](https://www.themoviedb.org/settings/api).
3. Jalankan: `npm run dev`, lalu buka http://localhost:3000

Token hanya dibaca di server. Jangan memberi awalan `NEXT_PUBLIC_` dan jangan meng-commit `.env.local`.

### Asisten AI

Asisten memakai Gemini API. Gemini hanya menerjemahkan kalimat menjadi saringan dan memilih dari film yang sudah ditemukan di TMDB, jadi judulnya tidak pernah karangan.

1. Buat kunci di [Google AI Studio](https://aistudio.google.com/apikey), lalu isi `GEMINI_API_KEY`.
2. Isi `ASK_CODE` dengan kode buatan sendiri, minimal 12 karakter.
3. Buka `/id/ask` dan masukkan kodenya sekali di setiap perangkat. Mengganti `ASK_CODE` mencabut semua akses lama.

Tanpa kedua nilai itu, fiturnya tidak tampil. Jangan membuka fitur ini untuk umum selama memakai jatah gratis: [syarat Gemini API](https://aistudio.google.com/docs/terms) melarang aplikasi yang mungkin dipakai anak di bawah 18 tahun, dan mewajibkan paket berbayar untuk pengguna di Eropa. Pada jatah gratis, Google juga boleh memakai teks yang dikirim untuk mengembangkan produknya.

### Nonton bareng

Suara disimpan di [Upstash Redis](https://upstash.com/pricing/redis) dan terhapus sendiri setelah 24 jam. Yang tersimpan hanya ID film dan ID acak per peramban, tanpa nama. Bila seseorang mengikutkan seleranya, ID film yang ia nilai, tonton, dan lewati ikut tersimpan di ruang itu.

1. Di Vercel, pasang integrasi Upstash for Redis dengan paket gratis, lalu hubungkan ke proyek ini. `KV_REST_API_URL` dan `KV_REST_API_TOKEN` terisi otomatis.
2. Untuk mencobanya di laptop, salin kedua nilai itu ke `.env.local`.

Tanpa kedua nilai itu, tombolnya tidak tampil. Paket gratis dibatasi 500 ribu perintah per bulan (satu layar nonton bareng memakai 150 sampai 900 per jam, tergantung ramainya), dan database yang tidak dipakai sekitar 30 hari [dihapus oleh Upstash](https://upstash.com/docs/redis/help/faq).

### Masuk dengan Google

Butuh database di atas. Tanpa ketiga nilai di bawah, tombolnya tidak tampil.

1. Di [Google Cloud Console](https://console.cloud.google.com/auth/clients), buat OAuth client jenis **Web application**. Isi *Authorized redirect URI* dengan alamat aplikasi ditambah `/api/sync/google/selesai`, misalnya `http://localhost:3000/api/sync/google/selesai`.
2. Isi `GOOGLE_CLIENT_ID` dan `GOOGLE_CLIENT_SECRET` dari sana.
3. Isi `ACCOUNT_KEY` dengan teks acak minimal 32 karakter, lalu simpan salinannya. Bila hilang atau diganti, semua akun terputus dari datanya.

Pakai proyek Google dan `ACCOUNT_KEY` yang berbeda untuk laptop dan situs publik. Untuk aplikasi yang dibuka ke umum, [Google mewajibkan](https://developers.google.com/identity/protocols/oauth2/policies) halaman depan, kebijakan privasi, dan ketentuan layanan di domain yang terverifikasi. Halamannya ada di `/id/privacy` dan `/id/terms`; sesuaikan isinya bila kamu menjalankan salinan sendiri.

## Merawat situs publik

Jalankan dari folder proyek. Semuanya membaca alamat database dari `.env.local`.

| Perintah | Hasil |
|---|---|
| `npm run galat` | Galat 14 hari terakhir di situs publik |
| `npm run cadangan` | Salinan semua daftar yang tersinkron, di folder `cadangan` |
| `npm run pulihkan -- cadangan/<berkas>` | Daftar yang hilang dari database. Tambahkan `--jalankan` untuk mengembalikannya |

Cara kerja dan batasnya ada di [docs/ARSITEKTUR.md](docs/ARSITEKTUR.md).

## Uji otomatis

Setiap push ke `main` dan setiap pull request diuji di GitHub Actions: lint, build, lalu semua fitur. Hasilnya ada di tab **Actions**, dan GitHub mengirim email bila gagal. Di laptop: `npm test` (Node.js 22 atau lebih baru).

- Tidak butuh kunci apa pun. TMDB, Gemini, dan Google diganti data karangan di folder `uji`, jadi perubahan di layanan itu sendiri tidak terdeteksi.
- Nonton bareng, sinkron, dan masuk dengan Google diuji dengan Redis sungguhan. Di laptop ketiganya dilewati, kecuali `REDIS_URL` diisi alamat Redis khusus uji.
- Tampilannya diperiksa di Chrome sungguhan: setiap halaman dalam dua bahasa dan 16 lebar layar, dari HP kecil sampai layar lebar. Yang dicari: halaman yang bisa digeser ke samping, tulisan yang terpotong, dan header yang patah atau bertumpuk. Potret yang bermasalah ada di `uji/gambar`, dan di GitHub bisa diunduh di bagian **Artifacts**. Tanpa Chrome, uji ini dilewati di laptop; alamatnya bisa diisi lewat `CHROME_PATH`.
- Uji catatan tontonan membaca TypeScript langsung, jadi `npm test` butuh Node.js 22.18 atau lebih baru.
- `npm test` mengisi folder `.next` dengan data karangan. Jalankan `npm run build` lagi sebelum `npm start`.

## Struktur

| Lokasi | Isi |
|---|---|
| `src/app/[lang]` | Halaman untuk setiap bahasa |
| `src/components` | Komponen tampilan |
| `src/lib/tmdb.ts` | Semua akses ke TMDB, termasuk cache dan percobaan ulang |
| `src/lib/taste.ts` | Mengurutkan Malam ini dan Serial menurut judul yang disukai |
| `src/lib/series.ts` | Data serial dari TMDB; durasi dihitung per episode |
| `src/lib/person.ts` | Karya aktor dan sutradara, serta pencarian nama |
| `src/lib/episodes.ts` | Hitungan berapa episode yang muat |
| `src/lib/new-episodes.ts` | Pemeriksaan episode baru untuk serial yang sudah habis ditonton |
| `src/lib/my-series.ts` | Serial yang diikuti dan episode berikutnya, tersimpan di perangkat |
| `src/lib/log.ts` | Hitungan catatan tontonan per bulan |
| `src/lib/ask.ts` | Asisten AI: membaca permintaan dan memilih film lewat Gemini |
| `src/lib/access.ts` | Kode akses untuk asisten |
| `src/lib/room.ts` | Ruang nonton bareng: membuat, membaca, serta mencatat suara dan selera di Redis |
| `src/lib/redis.ts` | Akses ke Redis, dipakai nonton bareng dan sinkron |
| `src/lib/errors.ts` | Hitungan galat per hari di Redis, tanpa data pengguna |
| `alat/database.mjs` | Alat pemilik: cadangan, pemulihan, dan catatan galat |
| `src/lib/store.ts` | Daftar di perangkat, lengkap dengan waktu ubah dan penggabungannya |
| `src/lib/sync.ts` | Sinkron di browser: kapan mengirim dan menerima perubahan |
| `src/lib/account.ts` | Masuk dengan Google dan kunci grup milik akun |
| `src/lib/legal.ts` | Isi kebijakan privasi dan ketentuan layanan |
| `src/lib/sync-server.ts` | Sinkron di server: kode sambung, grup perangkat, dan penyimpanan |
| `src/lib/cookies.ts` | Layanan yang diingat dan ID film yang dilewati, dibaca server |
| `src/lib/query.ts` | Pembacaan dan pembuatan parameter URL |
| `src/lib/i18n.ts` | Teks dua bahasa dan nama genre |
| `uji` | Uji otomatis, data karangan, dan tiruan layanan luar |
| `.github/workflows/uji.yml` | Menjalankan uji di GitHub |
| `PRODUCT.md`, `DESIGN.md` | Keputusan produk dan desain |
| `docs/ARSITEKTUR.md` | Susunan sistem, tempat data disimpan, dan akun Google |

## Sumber data

Data dan gambar film berasal dari TMDB. Produk ini memakai API TMDB, tetapi tidak didukung atau disertifikasi oleh TMDB. Data layanan streaming berasal dari JustWatch.

## Pembuat

[Muhammad Ramdan](https://github.com/Ramdanskuy)
