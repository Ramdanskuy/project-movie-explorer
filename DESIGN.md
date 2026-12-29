---
name: Movie Explorer
description: Baliho cat dan papan jam main bioskop untuk memilih film malam ini.
colors:
  field-blue: "#1746d1"
  field-red: "#cf2a14"
  field-green: "#0a7a4c"
  field-yellow: "#ffc814"
  ink: "#10142b"
  ground: "#eef2fb"
  panel: "#ffffff"
  muted: "#4a5273"
  line: "#c3cde8"
  ground-dark: "#10142b"
  panel-dark: "#1b2147"
  ink-dark: "#eef2fb"
  muted-dark: "#aab4da"
  line-dark: "#3a4478"
typography:
  display:
    fontFamily: Passion One
    fontWeight: 700
    lineHeight: 0.9
  body:
    fontFamily: Archivo
    fontWeight: 400
rounded:
  none: 0px
---

# Desain Movie Explorer

## Gagasan

Satu film malam ini tampil sebesar baliho, lengkap dengan jam mulai dan jam selesai. Bukan hero gelap dengan baris poster.

## Warna

- **Bidang cat** (`field-*` di `globals.css`) mengisi seluruh baliho. Urutannya biru, merah, hijau, kuning menurut posisi film dalam daftar, atau menurut ID film di halaman detail.
- **Banner film** (`Backdrop`) dicetak satu warna ke dalam cat, tidak pernah tampil sebagai foto berwarna. Kepekatannya (`--print`) 50%, dan 35% di cat kuning supaya teks gelapnya tetap terbaca. Film tanpa banner memakai cat polos.
- Setiap bidang membawa pasangannya: `on-field` untuk teks, `act` dan `on-act` untuk tombol utama. Jangan memakai warna lain di atas cat.
- Halaman padat (Jelajah, Watchlist) memakai `ground` yang tenang. Cat penuh hanya untuk film yang sedang dipilih.
- `accent` berwarna biru di tema terang dan kuning di tema gelap: untuk pilihan aktif dan tindakan utama.

## Huruf

- **Passion One** (kelas `board`) untuk judul, angka jam, dan cap. Selalu kapital, kecuali angka.
- **Archivo** untuk semua teks lain, termasuk tombol dan label.
- Judul baliho punya tiga ukuran menurut panjangnya (`titleSize`).

## Bentuk

Sudut tegas, garis 2px, tanpa bayangan, gradasi, atau kaca. Pilihan aktif diblok penuh; pilihan lain hanya bergaris.

## Komponen

- **Papan jam** (`TimeBoard`): kotak putih, angka besar. Jam selesai ikut berubah saat jam mulai digeser, di papan maupun di daftar.
- **Cap** (`SeenStamp`): film yang sudah ditonton diberi cap kuning di daftar dan halaman detail. Halaman Malam ini tidak menyarankannya lagi.
- **Tidak tertarik:** film langsung berganti, dan "Urungkan" tampil 10 detik di bawah layar (di atas layar pada HP, supaya tidak menutupi tombol). Di layar kecil tombolnya hanya ikon jempol ke bawah.
- **Penilaian** (`TasteButtons`): tiga tombol teks, tampil hanya setelah film ditandai sudah ditonton, atau setelah satu episode serial ditonton. Di Malam ini dan Serial hasilnya satu kalimat di baliho, "Karena kamu suka …", di tempat yang sama dengan alasan asisten.
- **Pilihan** (`Chip`): berupa tautan, jadi setiap gabungan punya URL.
- **Asisten** (`AskForm`): satu kolom teks di panel di bawah baliho. Hasilnya memakai baliho yang sama, ditambah satu kalimat alasan. Baris "Dibaca sebagai" menunjukkan saringan yang dipakai supaya salah paham mudah terlihat.
- **Serial** (`SeriesPlan`): baliho menyebut jumlah episode dulu, lalu jam selesainya. Episode untuk malam ini diblok warna cat di daftar episode. Di halaman Serial, yang sedang diikuti (`ContinueSeries`) tampil di atas baliho karena itu pilihan tercepat. Episode baru ditandai cap kuning yang sama dengan "Sudah ditonton", ditambah kotak kecil di menu Serial sampai kabarnya dilihat.
- **Catatan tontonan** (`WatchLog`): satu bulan per tampilan, dengan total waktunya sebagai angka terbesar. Tanpa grafik. Film tanpa tanggal dilipat di bawah supaya bulan yang dibuka tetap yang utama.
- **Sinkron** (`SyncPanel`): di bawah Watchlist, juga saat daftarnya masih kosong, karena perangkat baru dimulai dari situ. Kodenya tampil sebesar jam di baliho supaya mudah disalin dari layar lain. Tombol Google memakai warna dan logo dari panduan merek Google, jadi sengaja tidak ikut tema. Pertanyaan saat keluar dan saat akunnya berbeda menggantikan isi panel, bukan jendela di atas halaman. "Keluarkan perangkat lain" dan "Hapus akun" berupa tautan teks karena jarang dipakai, dan selalu bertanya dulu.
- **Orang** (`person/[id]`): baliho pendek dengan foto di kiri dan banner karya terkenalnya sebagai cetakan cat. Di hasil pencarian, orang tampil sebagai baris ringkas supaya poster film tidak terdorong jauh.
- **Nonton bareng** (`Together`): daftar film di kiri, film teratas di kanan; di HP daftarnya lebih dulu, dan bilah film teratas menempel di tepi bawah layar sebagai jalan ke hasilnya. Baris yang ditandai diisi warna cat. Label "Teratas" menempel di poster supaya tinggi baris tidak berubah saat suara bergeser. Film dari gabungan selera tampil lebih dulu di bawah judul "Cocok untuk kalian", dengan alasannya di baris yang sama. Ruang serial memakai tampilan yang sama; jumlah episode menggantikan durasi film. Serial yang sudah berjalan menampilkan posisi pembacanya sebagai ganti tombol simpan.
- **Poster tanpa gambar, gagal, atau lama dimuat:** judul film mengisi bidangnya.

## Gerak

Satu gerakan khas: saat film diganti, empat panel warna lama terangkat dan membuka cat yang baru. Dimatikan bila pengguna memilih gerakan minimal.

Film berganti sendiri tiap 8 detik. Garis di tepi bawah baliho (`.countdown`) adalah penunjuk sekaligus pengatur waktunya.

- Berhenti sampai dilanjutkan: tombol jeda ditekan, jam digeser, film disimpan, atau film dipilih dari daftar.
- Berhenti sementara: penunjuk ada di jam, detail, atau simpan; fokus keyboard di baliho; atau baliho keluar dari layar.
- Tidak berjalan bila pengguna memilih gerakan minimal; tombol sebelumnya dan berikutnya tetap ada.
- Tinggi baliho mengikuti judul terpanjang dalam daftar, supaya kontrol tidak bergeser saat film berganti.

## Aturan

- Durasi dan jam selesai tampil bila datanya ada; jangan mengarang durasi pada daftar yang tidak memuatnya.
- Teks minimal kontras 4,5:1 di semua bidang.
- Target sentuh minimal 44px.
- Logo TMDB (`public/tmdb.svg`) hanya di footer, lebih kecil dari logo aplikasi. Warna dan proporsinya tidak boleh diubah.
