# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Stack

Next.js, TypeScript, dan Tailwind CSS. Dipilih pengguna. Target deploy yang direkomendasikan: Vercel (belum dikonfirmasi).

## Users

Pemilik project dan teman-temannya, mahasiswa di Indonesia, yang ingin menonton film dan perlu memilih satu judul tanpa lama mencari.

## Product Purpose

Aplikasi pencari film untuk dipakai sehari-hari. Berhasil bila pengguna cepat menemukan satu film yang cocok dengan waktu, selera, dan layanan yang tersedia, lalu berhenti mencari.

## Positioning

Membantu memutuskan tontonan malam ini berdasarkan durasi, genre, suasana, dan tempat menontonnya di Indonesia, bukan sekadar memajang katalog.

## Operating Context

Dipakai saat hendak menonton, sendiri atau bersama teman, dari ponsel maupun laptop.

## Capabilities and Constraints

- Data film, gambar, dan ketersediaan layanan berasal dari TMDB. Data layanan streaming di TMDB disediakan JustWatch dan wajib diberi atribusi.
- Aplikasi wajib memuat atribusi TMDB.
- Token TMDB hanya boleh ada di server, tidak di kode atau browser.
- Fitur yang dipertahankan dari versi lama: tren, populer, rating tertinggi, segera tayang, pencarian judul, filter genre, urutan, detail film, trailer, rekomendasi, riwayat pencarian, tema gelap dan terang.
- Setiap film, pencarian, dan filter punya URL sendiri.
- Tampilan dua bahasa, Indonesia dan Inggris. Sinopsis Indonesia yang kosong memakai versi Inggris.
- Watchlist disimpan di perangkat, tanpa akun. Pengguna bisa menyamakannya antarperangkat dengan kode sekali pakai; perubahan terakhir pada tiap judul yang berlaku, dan salinan di server terhapus bila semua perangkat diputuskan atau setelah 180 hari tidak dibuka.
- Akun Google opsional, untuk yang ingin daftarnya tetap ada walaupun ganti perangkat. Yang diminta hanya nomor akunnya, tanpa nama dan email. Daftar di perangkat tidak pernah masuk ke akun lain tanpa ditanya, dan saat keluar pengguna memilih daftarnya ditinggal atau dihapus dari perangkat itu.
- Pengguna bisa mengeluarkan perangkat lain dan menghapus akunnya sendiri. Penghapusan berlaku seketika di database, tetapi tidak menyentuh daftar di tiap perangkat.
- Kebijakan privasi dan ketentuan layanan harus sesuai dengan yang dilakukan kode. Kontaknya lewat GitHub Issues.
- Menyimpan film yang sudah ditonton berarti mau menontonnya lagi: nilai dan tanggalnya tetap, dan filmnya pindah ke "Mau ditonton". Setelah ditandai lagi, tanggalnya menjadi hari itu, karena setiap film hanya punya satu tanggal.
- Catatan tontonan memakai tanggal saat judul ditandai, dan tanggal film bisa diubah atau dikosongkan karena banyak film ditandai lama setelah ditonton. Film dari sebelum ada catatan masuk "Tanpa tanggal"; tanggalnya tidak dikira-kira. Episode dihitung per bulan, hanya dari tombol "Tandai … episode ditonton", bukan dari memindahkan posisi.
- Selera hanya dibaca dari penilaian Suka dan Kurang suka, bukan dari "Tidak tertarik", karena film bisa dilewati dengan alasan lain. Yang dipakai delapan penilaian terbaru dari tiap jenis. Paling banyak setengah pilihan dicarikan khusus; sisanya tetap judul populer, supaya pilihannya tidak itu-itu saja. Selera film dan serial dibaca terpisah.
- Asisten AI menerima judul film yang dinilai, tetapi hanya untuk memilih di antara film yang sudah cocok dengan permintaan. Permintaannya selalu yang utama, dan halaman asisten memberi tahu bahwa judul itu dikirim ke Google.
- Asisten AI memakai jatah gratis Gemini (dipilih pengguna), jadi hanya untuk orang dewasa yang diberi kode, bukan untuk umum.
- Serial: yang dijawab adalah "cukup berapa episode malam ini". Setengah episode tidak dihitung, dan hitungannya memakai durasi tiap episode karena durasi rata-rata di TMDB sering kosong.
- Kabar episode baru hanya untuk serial yang sudah habis ditonton, dan hanya di dalam aplikasi: tidak ada notifikasi. Serial yang terakhir ditonton tetap paling depan di Lanjutkan, disusul yang punya episode baru.
- Halaman orang dimulai dari film yang bisa ditonton malam ini, baru daftar karyanya. Acara bincang tidak dihitung sebagai peran, dan peran singkat turun ke bawah.
- Hanya film dan serial pilihan malam ini yang halamannya disimpan utuh di server terdekat. Halaman lain menampilkan kerangka dulu lalu isinya, supaya jatah cache Vercel tidak habis oleh perayap. Isi halaman film dan serial, serta kepala halaman orang, tetap tidak boleh bergantung pada cookie; yang khusus pengguna dibaca di browser atau dimuat terpisah.
- Perayap mesin pencari hanya diminta membuka halaman utama (`public/robots.txt`); pratinjau tautan yang dibagikan tetap jalan.
- Nonton bareng terbuka untuk siapa saja yang punya tautannya. Tidak ada nama atau akun, dan ruangnya terhapus setelah 24 jam.
- Satu ruang nonton bareng berisi film saja atau serial saja, sesuai halaman tempat ruangnya dibuat. Jumlah episode di ruang serial dihitung dari awal serial untuk waktu pilihan pembuat ruang, supaya semua orang membandingkan angka yang sama. Seleranya juga dibaca dari jenis yang sama.
- Selera di nonton bareng hanya ikut bila orangnya menekan tombolnya sendiri, karena judul kesukaannya bisa terlihat sebagai alasan. Yang belum pernah menilai film diwakili film yang ditandainya di ruang itu. Mulai dua orang, paling banyak lima film ditambahkan sesuai waktu, suasana, dan layanan pilihan pembuat ruang; penilaian orang yang paling tidak cocok dihitung lebih berat. Ruang dari asisten AI tidak memakainya, karena permintaan di sana lebih rinci daripada saringan itu.
- "Suasana" bukan data TMDB; harus diterjemahkan dari genre atau kata kunci.

## Brand Commitments

- Nama: Movie Explorer.
- Tidak meniru Netflix.

## Evidence on Hand

Data nyata dari TMDB. Tidak ada testimoni, jumlah pengguna, atau klaim lain; jangan dibuat-buat.

## Product Principles

1. Bantu memutuskan, bukan menambah pilihan.
2. Waktu pengguna adalah batasan utama; durasi selalu terlihat.
3. Tampilkan hanya film yang benar-benar layak dan bisa ditonton.
4. Bila gagal, jelaskan sebabnya dan beri jalan keluar.

## Accessibility & Inclusion

Semua fungsi bisa dipakai dengan keyboard. Belum ada standar khusus yang ditetapkan.
