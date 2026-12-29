import type { Lang } from "./i18n";

/** Dipisah dari i18n.ts supaya teks panjang ini tidak ikut terkirim ke browser bersama komponen. */
export type LegalDoc = { intro: string; sections: { title: string; body?: string[]; list?: [name: string, text: string][] }[] };

export const CONTACT = "https://github.com/Ramdanskuy/project-movie-explorer/issues";
/** Ubah setiap kali isinya berubah. Isinya harus sesuai dengan yang dilakukan kode; daftarnya di docs/ARSITEKTUR.md. */
export const LEGAL_DATE = "2026-12-29";

export const PRIVACY: Record<Lang, LegalDoc> = {
  id: {
    intro: "Movie Explorer bisa dipakai tanpa akun, dan daftarmu tersimpan di perangkatmu sendiri. Tidak ada iklan, tidak ada pelacak, dan datamu tidak dijual. Halaman ini menjelaskan apa yang disimpan, di mana, dan cara menghapusnya.",
    sections: [
      {
        title: "Yang tersimpan di perangkatmu",
        body: ["Data ini ada di browser yang kamu pakai. Menghapus data situs di browser juga menghapusnya."],
        list: [
          ["Daftar dan catatan", "Film dan serial yang kamu simpan, posisi episode, penilaian, dan tanggal menonton."],
          ["Pencarian dan tema", "Lima pencarian terakhir, serta pilihan tema terang atau gelap."],
          ["Cookie pilihan", "Layanan streaming, lama waktu menonton, serta judul yang kamu lewati, sukai, dan ikuti. Server membacanya saat memilihkan film, tetapi tidak menyimpannya. Berlaku sampai 365 hari."],
          ["Cookie untuk fitur tertentu", "Sinkron (180 hari), nonton bareng (30 hari), asisten (365 hari), dan proses masuk dengan Google (10 menit)."],
        ],
      },
      {
        title: "Yang tersimpan di database",
        body: ["Database hanya dipakai kalau kamu memakai fitur di bawah ini."],
        list: [
          ["Sinkron dengan kode", "Salinan daftar dan catatanmu. Terhapus bila semua perangkat diputuskan, atau tidak dibuka selama 180 hari."],
          ["Sinkron dengan akun Google", "Salinan yang sama, disimpan sampai kamu menghapus akunmu."],
          ["Nonton bareng", "Judul yang dipilih, suara, dan selera yang kamu ikutkan, dengan nomor acak tanpa nama. Terhapus setelah 24 jam. Siapa pun yang punya tautan ruangnya bisa ikut."],
          ["Batas percobaan", "Alamat IP yang sudah disamarkan, paling lama satu jam, untuk mencegah penyalahgunaan."],
          ["Laporan galat", "Saat aplikasi bermasalah, pesan teknis, jenis halaman, dan jumlah kejadiannya dicatat selama 14 hari. Alamat IP, akun, dan isi daftarmu tidak ikut dicatat."],
          ["Cadangan", "Salinan daftar yang tersinkron, disimpan pengelola paling lama 30 hari untuk memulihkan data bila database rusak."],
        ],
      },
      {
        title: "Masuk dengan Google",
        body: [
          "Masuk dengan Google tidak wajib. Aplikasi ini hanya meminta nomor akunmu dari Google. Nama, email, foto, dan kontakmu tidak diminta.",
          "Nomor itu dipakai sekali saat kamu masuk, untuk menghitung kunci tempat daftarmu disimpan. Nomornya sendiri tidak disimpan, tidak dibagikan ke pihak lain, dan tidak dipakai untuk iklan.",
        ],
      },
      {
        title: "Layanan lain yang terlibat",
        body: ["Layanan ini memproses data menurut kebijakannya masing-masing, dan servernya bisa berada di luar Indonesia."],
        list: [
          ["Vercel", "Menjalankan aplikasi ini. Seperti penyedia situs pada umumnya, Vercel menerima alamat IP dan jenis browsermu."],
          ["Upstash", "Menyimpan database."],
          ["TMDB", "Sumber data film. Posternya dimuat langsung dari TMDB, jadi TMDB menerima alamat IP-mu. Kata yang kamu cari diteruskan ke TMDB oleh server kami, tanpa alamat IP-mu."],
          ["YouTube", "Hanya terhubung saat kamu memutar trailer."],
          ["Google Gemini", "Hanya untuk asisten AI, yang dibuka dengan kode. Yang dikirim adalah kalimat permintaanmu serta judul yang kamu sukai dan kurang sukai. Google bisa memakai teks itu untuk mengembangkan produknya, jadi jangan menulis hal pribadi di sana."],
        ],
      },
      {
        title: "Menghapus datamu",
        list: [
          ["Akun Google", "Buka Watchlist, lalu pilih Hapus akun. Isinya langsung dihapus dari database, dan semua perangkat dikeluarkan. Salinan di cadangan ikut hilang paling lama 30 hari kemudian."],
          ["Sinkron dengan kode", "Pilih Putuskan perangkat ini di setiap perangkat. Salinannya terhapus saat perangkat terakhir diputuskan, dan dari cadangan paling lama 30 hari kemudian."],
          ["Di perangkat", "Hapus data situs ini lewat pengaturan browsermu."],
        ],
        body: ["Karena kami tidak menyimpan nama atau email, kami tidak bisa mengetahui akun mana yang milikmu. Jadi penghapusan hanya bisa dilakukan olehmu sendiri dari aplikasi."],
      },
      { title: "Perubahan dan kontak", body: ["Bila isi halaman ini berubah, tanggal di atas ikut diperbarui. Pertanyaan bisa dikirim lewat halaman di bawah. Halaman itu bisa dibaca semua orang, jadi jangan menulis data pribadi di sana."] },
    ],
  },
  en: {
    intro: "You can use Movie Explorer without an account, and your list is stored on your own device. There are no ads and no trackers, and your data is not sold. This page explains what is stored, where, and how to delete it.",
    sections: [
      {
        title: "Stored on your device",
        body: ["This data stays in the browser you use. Clearing this site's data in your browser deletes it."],
        list: [
          ["Lists and log", "Films and series you save, your episode progress, ratings, and the dates you watched them."],
          ["Searches and theme", "Your last five searches, and your choice of light or dark theme."],
          ["Preference cookies", "Your streaming services, how long you want to watch, and the titles you skipped, liked, and follow. The server reads them to choose films for you but does not store them. They last up to 365 days."],
          ["Cookies for specific features", "Sync (180 days), watching together (30 days), the assistant (365 days), and signing in with Google (10 minutes)."],
        ],
      },
      {
        title: "Stored in the database",
        body: ["The database is only used if you use one of these features."],
        list: [
          ["Sync with a code", "A copy of your lists and log. Deleted once every device is unlinked, or after 180 days without a visit."],
          ["Sync with a Google account", "The same copy, kept until you delete your account."],
          ["Watching together", "The chosen titles, votes, and any taste you share, under a random number and no name. Deleted after 24 hours. Anyone with the room's link can join."],
          ["Attempt limits", "A disguised form of your IP address, for up to one hour, to prevent abuse."],
          ["Error reports", "When something breaks, the technical message, the type of page, and how often it happened are kept for 14 days. Your IP address, account, and lists are not recorded."],
          ["Backups", "A copy of synced lists, kept by the operator for up to 30 days to restore data if the database fails."],
        ],
      },
      {
        title: "Signing in with Google",
        body: [
          "Signing in with Google is optional. This app only asks Google for your account number. It does not ask for your name, email, photo, or contacts.",
          "That number is used once, when you sign in, to work out the key to where your list is stored. The number itself is not stored, not shared with anyone else, and not used for ads.",
        ],
      },
      {
        title: "Other services involved",
        body: ["These services process data under their own policies, and their servers may be outside Indonesia."],
        list: [
          ["Vercel", "Runs this app. Like most website hosts, Vercel receives your IP address and browser type."],
          ["Upstash", "Hosts the database."],
          ["TMDB", "The source of film data. Posters load directly from TMDB, so TMDB receives your IP address. Our server passes your search words to TMDB, without your IP address."],
          ["YouTube", "Only contacted when you play a trailer."],
          ["Google Gemini", "Only for the AI assistant, which needs a code. What is sent is the text of your request and the titles you liked and disliked. Google may use that text to improve its products, so don't write anything personal there."],
        ],
      },
      {
        title: "Deleting your data",
        list: [
          ["Google account", "Open Watchlist, then choose Delete account. Its contents are removed from the database right away, and all devices are signed out. Copies in backups are gone within 30 days."],
          ["Sync with a code", "Choose Unlink this device on every device. The copy is deleted when the last one is unlinked, and is gone from backups within 30 days."],
          ["On your device", "Clear this site's data in your browser settings."],
        ],
        body: ["We don't store names or emails, so we can't tell which account is yours. That means only you can delete it, from within the app."],
      },
      { title: "Changes and contact", body: ["If this page changes, the date above is updated. You can send questions through the page below. Everyone can read that page, so don't include personal data."] },
    ],
  },
};

export const TERMS: Record<Lang, LegalDoc> = {
  id: {
    intro: "Movie Explorer adalah proyek pribadi yang gratis, untuk membantu memilih film dan serial. Dengan memakainya, kamu menyetujui ketentuan di halaman ini.",
    sections: [
      { title: "Tentang layanannya", body: ["Aplikasi ini memberi informasi dan saran tontonan. Film dan serialnya tidak diputar atau disimpan di sini.", "Data film berasal dari TMDB dan bisa keliru atau terlambat diperbarui, termasuk durasi, tanggal tayang, dan layanan yang menayangkannya. Saran dari asisten AI juga bisa meleset."] },
      { title: "Penggunaan yang wajar", body: ["Jangan mencoba menebak kode atau masuk ke data orang lain, membanjiri layanan dengan permintaan otomatis, atau memakainya untuk hal yang melanggar hukum. Akses yang mengganggu bisa dibatasi."] },
      { title: "Kode dan akunmu", body: ["Siapa pun yang memakai kode sambungmu bisa melihat dan mengubah daftarmu, jadi jangan membagikannya. Tautan nonton bareng memang dibuat untuk dibagikan ke teman.", "Kamu bisa berhenti kapan saja dan menghapus akunmu dari halaman Watchlist."] },
      { title: "Tanpa jaminan", body: ["Layanan ini diberikan apa adanya. Fiturnya bisa berubah, terganggu, atau dihentikan, dan daftar yang tersimpan bisa hilang. Sejauh diizinkan hukum, pengelola tidak bertanggung jawab atas kerugian karena pemakaian aplikasi ini."] },
      { title: "Milik pihak lain", body: ["Judul, poster, dan trailer adalah milik pemiliknya masing-masing. Aplikasi ini memakai API TMDB, tetapi tidak didukung atau disertifikasi oleh TMDB."] },
      { title: "Perubahan dan kontak", body: ["Bila ketentuan ini berubah, tanggal di atas ikut diperbarui. Pertanyaan bisa dikirim lewat halaman di bawah. Halaman itu bisa dibaca semua orang, jadi jangan menulis data pribadi di sana."] },
    ],
  },
  en: {
    intro: "Movie Explorer is a free personal project that helps you choose films and series. By using it, you agree to the terms on this page.",
    sections: [
      { title: "About the service", body: ["This app gives information and suggestions about what to watch. It does not play or store films or series.", "Film data comes from TMDB and can be wrong or out of date, including runtimes, release dates, and where a title is streaming. Suggestions from the AI assistant can miss the mark too."] },
      { title: "Fair use", body: ["Don't try to guess codes or get into other people's data, flood the service with automated requests, or use it for anything unlawful. Disruptive access may be limited."] },
      { title: "Your codes and account", body: ["Anyone who uses your link code can see and change your list, so don't share it. Links for watching together are meant to be shared with friends.", "You can stop at any time and delete your account from the Watchlist page."] },
      { title: "No warranty", body: ["The service is provided as is. Features may change, fail, or be discontinued, and saved lists may be lost. To the extent the law allows, the operator is not liable for losses from using this app."] },
      { title: "Content owned by others", body: ["Titles, posters, and trailers belong to their respective owners. This product uses the TMDB API but is not endorsed or certified by TMDB."] },
      { title: "Changes and contact", body: ["If these terms change, the date above is updated. You can send questions through the page below. Everyone can read that page, so don't include personal data."] },
    ],
  },
};
