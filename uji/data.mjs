/** Film, serial, dan orang karangan untuk uji. Tanggalnya mengikuti hari ini, sisanya selalu sama. */
export const RAHASIA = { tmdb: "token-tmdb-tiruan", gemini: "kunci-gemini-tiruan", kode: "kode-uji-asisten", redis: "token-redis-tiruan", googleId: "id-google-tiruan", googleRahasia: "rahasia-google-tiruan", kunciAkun: "kunci-akun-tiruan-untuk-uji-saja-123" };
/** Ruang yang selalu dijawab galat oleh database tiruan. */
export const RUANG_RUSAK = "matimati";

export const hari = (geser) => new Date(Date.now() + geser * 86_400_000).toISOString().slice(0, 10);
const deret = (n, isi) => Array.from({ length: n }, (_, i) => isi(i + 1));
const LAYANAN = [{ provider_id: 8, provider_name: "Netflix" }, { provider_id: 489, provider_name: "Vidio" }, { provider_id: 159, provider_name: "Catchplay" }];
/** Setiap judul keempat hanya bisa disewa, jadi tidak boleh muncul di "Malam ini". */
const tawaran = (id) => (LAYANAN[id % 4] ? { flatrate: [LAYANAN[id % 4]] } : { rent: [LAYANAN[2]] });

const GENRE_FILM = [28, 12, 16, 35, 80, 99, 18, 10751, 14, 36, 27, 10402, 9648, 10749, 878, 53, 10752, 37];
const GENRE_SERIAL = [10759, 16, 35, 80, 99, 18, 10751, 9648, 10765];

const film = (id, isi = {}) => ({
  id, title: `Film Uji ${id}`, original_title: `Film Uji ${id}`, original_language: id % 6 === 0 ? "id" : "en",
  poster_path: `/film${id}.jpg`, backdrop_path: `/latar${id}.jpg`, release_date: `${1980 + (id % 45)}-06-15`,
  vote_average: 6.6 + (id % 20) / 10, vote_count: 9000 - id * 50, popularity: 1000 - id, adult: false,
  overview: `English overview ${id}.`, sinopsis: `Sinopsis film ${id}.`, runtime: 62 + ((id * 13) % 100),
  genre_ids: [GENRE_FILM[id % 18], GENRE_FILM[(id * 7 + 3) % 18]], tawaran: tawaran(id), ...isi,
});
/** Judul terpanjang yang wajar, dengan satu kata yang tidak muat di layar HP. */
export const JUDUL_PANJANG = "Supercalifragilisticexpialidocious dan Petualangan Panjang di Ujung Dunia";
export const FILM = [
  ...deret(80, (id) => film(id)),
  // TMDB ikut mencocokkan durasi versi rilis lain: lolos saringan 90 menit padahal filmnya 140 menit.
  film(901, { title: "Film Versi Lain", popularity: 5000, vote_count: 8000, runtime: 140, durasiSaringan: 85, tawaran: { flatrate: [LAYANAN[0]] } }),
  film(902, { title: "Film Segera", release_date: hari(30), vote_count: 0 }),
  film(903, { title: `Judul <b>tebal</b> & "kutip"`, vote_count: 100, poster_path: null, sinopsis: "", tawaran: {} }),
  film(904, { title: JUDUL_PANJANG, vote_count: 100 }),
];

const episode = (n, menit, geser = -400) => ({ episode_number: n, name: `Bagian ${n}`, runtime: menit, air_date: hari(geser) });
const serial = (id, isi = {}) => ({
  id, name: `Serial Uji ${id}`, original_name: `Serial Uji ${id}`, original_language: "en",
  poster_path: `/serial${id}.jpg`, backdrop_path: `/latarserial${id}.jpg`, first_air_date: `${1990 + (id % 30)}-03-10`,
  vote_average: 7.1 + (id % 15) / 10, vote_count: 9000 - id * 50, popularity: 500 - id, adult: false,
  overview: `English overview ${id}.`, sinopsis: `Sinopsis serial ${id}.`, status: id % 2 ? "Ended" : "Returning Series",
  genre_ids: [GENRE_SERIAL[id % 9], GENRE_SERIAL[(id * 4 + 1) % 9]], tawaran: tawaran(id), berikutnya: null,
  musim: deret(1 + (id % 3), () => deret(5 + (id % 6), (n) => episode(n, 20 + ((id * 11) % 50) + (n % 3)))), ...isi,
});
export const SERIAL = [
  ...deret(40, (id) => serial(id)),
  serial(501, {
    name: "Serial Tayang", vote_count: 50, status: "Returning Series", berikutnya: hari(7),
    musim: [deret(4, (n) => episode(n, 45)), [episode(1, 45, -15), episode(2, 46, -8), episode(3, 47, -1), episode(4, 45, 7), episode(5, 45, 14)]],
  }),
  // Durasi episode genap kosong, seperti yang sering terjadi di TMDB.
  serial(502, { name: "Serial Tamat", vote_count: 60, status: "Ended", musim: [deret(8, (n) => episode(n, n % 2 ? 50 : null)), deret(6, (n) => episode(n, 50))] }),
  serial(503, { name: "Serial Panjang", vote_count: 70, status: "Ended", musim: [deret(300, (n) => episode(n, 24))] }),
];

const kru = (id, job, department) => ({ jenis: "movie", id, job, department });
const peran = (jenis, id, character, isi = {}) => ({ jenis, id, character, order: 0, ...isi });
export const SUTRADARA = 525; // ID yang halamannya disiapkan saat build.
export const PEMERAN = 2;
export const PEMUSIK = 3;
export const ORANG = [
  {
    id: SUTRADARA, name: "Sari Sutradara", known_for_department: "Directing", biography: "English biography of Sari.", biografi: "", birthday: "1980-01-01", deathday: null,
    cast: [peran("movie", 15, "Tamu")],
    crew: [...deret(12, (id) => kru(id, "Director", "Directing")), ...[1, 2, 13].map((id) => kru(id, "Writer", "Writing")), ...[1, 14].map((id) => kru(id, "Producer", "Production"))],
  },
  {
    id: PEMERAN, name: "Budi Pemeran", known_for_department: "Acting", biography: "English biography of Budi.", biografi: "Biografi Budi.", birthday: "1950-01-01", deathday: "2020-02-03",
    cast: [
      ...deret(30, (id) => peran("movie", id + 20, `Tokoh ${id + 20}`)),
      peran("tv", 1, "Bintang tamu", { episode_count: 1 }), peran("tv", 4, "Dirinya sendiri (Self)", { episode_count: 90 }),
    ],
    crew: [],
  },
  { id: PEMUSIK, name: "Dewi Musik", known_for_department: "Sound", biography: "", biografi: "", birthday: null, deathday: null, cast: [], crew: deret(4, (id) => kru(id, "Original Music Composer", "Sound")) },
  { id: 4, name: "Sari Tanpa Karya", known_for_department: "Acting", biography: "", biografi: "", birthday: null, deathday: null, cast: [], crew: [] },
];

export const cariFilm = (id) => FILM.find((f) => f.id === id);
export const cariSerial = (id) => SERIAL.find((s) => s.id === id);
