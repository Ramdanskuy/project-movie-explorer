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
- **Cap** (`SeenStamp`): film yang sudah ditonton diberi cap kuning, tidak disembunyikan.
- **Pilihan** (`Chip`): berupa tautan, jadi setiap gabungan punya URL.
- **Poster tanpa gambar:** judul film mengisi bidangnya.

## Gerak

Satu gerakan khas: saat film diganti, empat panel warna lama terangkat dan membuka cat yang baru. Dimatikan bila pengguna memilih gerakan minimal.

## Aturan

- Durasi dan jam selesai tampil bila datanya ada; jangan mengarang durasi pada daftar yang tidak memuatnya.
- Teks minimal kontras 4,5:1 di semua bidang.
- Target sentuh minimal 44px.
