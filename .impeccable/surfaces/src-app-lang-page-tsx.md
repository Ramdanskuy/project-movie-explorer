---
version: 1
slug: "src-app-lang-page-tsx"
primary_target: "src/app/[lang]/page.tsx"
related_targets: []
---

# Beranda: malam ini

Mode: Operate. Tugas: memilih satu film yang bisa selesai malam ini. Data: TMDB (region ID). Batasan: token hanya di server, dua bahasa, tanpa meniru Netflix.

## Direction contract

THESIS: Satu film malam ini tampil sebesar baliho, dengan jam mulai dan jam selesai. Menolak hero gelap dengan baris poster.

OWN-WORLD: Bidang cat enamel dengan banner film tercetak satu warna di dalamnya: biru #1746d1, merah #cf2a14, hijau #0a7a4c, kuning #ffc814; tinta #10142b. Huruf papan tebal Passion One, teks Archivo. Sudut tegas, tanpa bayangan, kaca, atau gradasi. Halaman padat memakai dasar biru pucat yang tenang.

STORY: Pengguna melihat satu saran, tahu selesai jam berapa dan ditonton di mana, lalu menonton atau mengganti film.

FIRST VIEWPORT: Satu bidang warna selebar layar. Kiri dua pertiga: judul raksasa, info singkat, kotak MULAI dan SELESAI, tombol utama. Kanan sepertiga: poster penuh sampai tepi. Di bawahnya tiga kelompok pilihan: waktu, suasana, layanan.

FORM: Baliho lukis dan papan jam main bioskop Indonesia; kandidat ke-3; seed fff45c1e. Code-led.

Interaksi khas: mengganti film mengecat ulang seluruh bidang lewat empat panel tegak, dan menggeser jam mulai mengubah jam selesai di semua daftar.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance
