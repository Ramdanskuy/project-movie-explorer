/**
 * Dimuat ke dalam Next.js sebelum aplikasi jalan (lihat jalankan.mjs) dan menggantikan semua layanan luar:
 * TMDB dan Gemini dijawab dari data karangan, sedangkan perintah database diteruskan ke Redis di REDIS_URL.
 * Alamat lain ditolak, supaya uji tidak pernah menyentuh layanan asli.
 */
import { appendFileSync } from "node:fs";
import net from "node:net";
import tls from "node:tls";
import { cariFilm, cariSerial, FILM, ORANG, RAHASIA, RUANG_RUSAK, SERIAL } from "./data.mjs";

const asli = globalThis.fetch;
const jawab = (isi, status = 200) => Response.json(isi, { status });

globalThis.fetch = async (masukan, init) => {
  const url = new URL(masukan?.url ?? masukan);
  const kepala = new Headers(init?.headers);
  if (url.hostname === "api.themoviedb.org") return kepala.get("authorization") === `Bearer ${RAHASIA.tmdb}` ? tmdb(url) : jawab({}, 401);
  if (url.hostname === "generativelanguage.googleapis.com") return gemini(url, kepala, JSON.parse(init.body));
  if (url.hostname === "redis.uji") return kepala.get("authorization") === `Bearer ${RAHASIA.redis}` ? database(JSON.parse(init.body)) : jawab({ error: "WRONGPASS" }, 401);
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) return asli(masukan, init);
  throw new Error(`Uji mencoba menghubungi ${url.hostname}`);
};

// ---------- TMDB ----------

const ringkas = ({ sinopsis, tawaran, durasiSaringan, runtime, musim, berikutnya, status, ...isi }) => isi; // eslint-disable-line @typescript-eslint/no-unused-vars
const tanggal = (x) => x.release_date ?? x.first_air_date;
const angka = (teks) => teks.split(/[|,]/).map(Number);
/** Di TMDB, koma berarti "semua" dan garis tegak berarti "salah satu". */
const punya = (daftar, teks) => (teks.includes("|") ? angka(teks).some((n) => daftar.includes(n)) : angka(teks).every((n) => daftar.includes(n)));
const karya = (id) => [...(ORANG.find((o) => o.id === id)?.cast ?? []), ...(ORANG.find((o) => o.id === id)?.crew ?? [])].filter((k) => k.jenis === "movie").map((k) => k.id);
const jangkauan = (x) => Object.entries(x.tawaran).filter(([jenis]) => ["flatrate", "free", "ads"].includes(jenis)).flatMap(([, daftar]) => daftar.map((l) => l.provider_id));

const SARINGAN = {
  with_watch_monetization_types: (x) => jangkauan(x).length > 0,
  with_watch_providers: (x, v) => punya(jangkauan(x), `${v}|`),
  with_genres: (x, v) => punya(x.genre_ids, v),
  without_genres: (x, v) => !angka(v).some((n) => x.genre_ids.includes(n)),
  with_people: (x, v) => angka(v).some((id) => karya(id).includes(x.id)),
  with_original_language: (x, v) => x.original_language === v,
  "with_runtime.gte": (x, v) => x.runtime >= Number(v),
  "with_runtime.lte": (x, v) => (x.durasiSaringan ?? x.runtime) <= Number(v),
  "vote_count.gte": (x, v) => x.vote_count >= Number(v),
  "vote_average.gte": (x, v) => x.vote_average >= Number(v),
};
for (const nama of ["release_date", "primary_release_date", "first_air_date"]) {
  SARINGAN[`${nama}.gte`] = (x, v) => tanggal(x) >= v;
  SARINGAN[`${nama}.lte`] = (x, v) => tanggal(x) <= v;
}
const TANPA_PENGARUH = ["language", "include_adult", "watch_region", "region", "with_type", "with_release_type", "page", "sort_by"];

function halaman(daftar, nomor) {
  return { results: daftar.slice((nomor - 1) * 20, nomor * 20).map(ringkas), total_pages: Math.ceil(daftar.length / 20), total_results: daftar.length };
}

function discover(daftar, params) {
  let hasil = daftar;
  for (const [nama, nilai] of params) {
    if (TANPA_PENGARUH.includes(nama)) continue;
    // Saringan baru di aplikasi harus dikenal di sini juga, supaya uji tidak lolos karena saringannya diabaikan.
    if (!SARINGAN[nama]) throw new Error(`Saringan TMDB "${nama}" belum ada di uji/tiruan.mjs`);
    hasil = hasil.filter((x) => SARINGAN[nama](x, nilai));
  }
  const kunci = params.get("sort_by").replace(".desc", "");
  const nilai = (x) => (kunci.endsWith("date") ? tanggal(x) : x[kunci]);
  return halaman([...hasil].sort((a, b) => (nilai(a) < nilai(b) ? 1 : nilai(a) > nilai(b) ? -1 : 0)), Number(params.get("page") ?? 1));
}

const cari = (daftar, params) => halaman(daftar.filter((x) => (x.title ?? x.name).toLowerCase().includes(params.get("query").toLowerCase())), Number(params.get("page") ?? 1));
const orang = ({ id, name }) => ({ id, name });
const pemain = (jenis, id) => ORANG.filter((o) => o.cast.some((k) => k.jenis === jenis && k.id === id)).map(orang);
const musim = (s, nomor) => s.musim[nomor - 1] && { episodes: s.musim[nomor - 1] };
const mirip = (daftar, id) => halaman(daftar.filter((x) => x.id > id && x.id <= id + 12), 1);
const tambahan = (x) => ({
  genres: x.genre_ids.map((id) => ({ id, name: `Genre ${id}` })),
  videos: { results: [{ key: `trailer${x.id}`, site: "YouTube", type: "Trailer", official: true, iso_639_1: "en" }] },
  translations: { translations: [{ iso_639_1: "id", data: { overview: x.sinopsis } }, { iso_639_1: "en", data: { overview: x.overview } }] },
  "watch/providers": { results: { ID: x.tawaran } },
});

function kredit({ jenis, id, ...isi }) {
  return { ...ringkas(jenis === "tv" ? cariSerial(id) : cariFilm(id)), media_type: jenis, ...isi };
}

function tmdb({ pathname, searchParams: params }) {
  const [, , bagian, id, sub, nomor] = pathname.split("/");
  const daftar = { movie: FILM, tv: SERIAL }[bagian === "movie" || bagian === "tv" ? bagian : id];
  if (bagian === "discover") return jawab(discover(daftar, params));
  if (bagian === "trending") return jawab(halaman(daftar, Number(params.get("page") ?? 1)));
  if (bagian === "search" && daftar) return jawab(cari(daftar, params));
  if (bagian === "search" && id === "person") {
    const cocok = ORANG.filter((o) => o.name.toLowerCase().includes(params.get("query").toLowerCase()));
    return jawab({ results: cocok.map((o) => ({ ...orang(o), profile_path: "/orang.jpg", known_for_department: o.known_for_department, popularity: 5, known_for: [...o.cast, ...o.crew] })) });
  }
  if (bagian === "person") {
    const o = ORANG.find((x) => x.id === Number(id));
    return o ? jawab({
      ...o, profile_path: "/orang.jpg", place_of_birth: "Pekanbaru, Indonesia", translations: { translations: [{ iso_639_1: "id", data: { biography: o.biografi } }] },
      combined_credits: { cast: o.cast.map(kredit), crew: o.crew.map(kredit) },
    }) : jawab({}, 404);
  }
  const x = daftar?.find((item) => item.id === Number(id));
  if (!x) return daftar ? jawab({}, 404) : jawab({ salah: pathname }, 400);
  if (sub === "recommendations") return jawab(mirip(FILM, x.id));
  if (sub === "season") return musim(x, Number(nomor)) ? jawab(musim(x, Number(nomor))) : jawab({}, 404);
  if (bagian === "movie") {
    const sutradara = ORANG.filter((o) => o.crew.some((k) => k.id === x.id && k.job === "Director"));
    return jawab({ ...ringkas(x), ...tambahan(x), runtime: x.runtime, recommendations: mirip(FILM, x.id), credits: { cast: pemain("movie", x.id), crew: sutradara.map((o) => ({ ...orang(o), job: "Director" })) } });
  }
  const seasons = x.musim.map((eps, i) => ({ season_number: i + 1, episode_count: eps.length, air_date: eps[0].air_date }));
  return jawab({
    ...ringkas(x), ...tambahan(x), status: x.status, seasons: [{ season_number: 0, episode_count: 3, air_date: "2000-01-01" }, ...seasons],
    last_episode_to_air: { season_number: seasons.length }, next_episode_to_air: x.berikutnya && { air_date: x.berikutnya },
    created_by: [orang(ORANG[0])], aggregate_credits: { cast: pemain("tv", x.id) }, recommendations: mirip(SERIAL, x.id), "season/1": musim(x, 1),
  });
}

// ---------- Gemini ----------

const KOSONG = { about_films: true, genres: [], avoid: [], max_minutes: null, from_year: null, to_year: null, language: null, services: [], like: null, person: null };
/** Jawaban dipilih dari kata yang ada di permintaan. */
const MAKSUD = {
  keluarga: { genres: [10751, 35], avoid: [27, 53, 80], max_minutes: 120 },
  mirip: { like: "Film Uji 20", max_minutes: 150 },
  indonesia: { language: "id" },
  netflix: { services: ["8"], from_year: 2000 },
  sutradara: { person: "Sari Sutradara" },
  asing: { person: "Zzqx Wvvkq" },
  cuaca: { about_films: false },
  ngawur: { genres: ["18; DROP", 99999, 18], avoid: "x", max_minutes: "banyak", from_year: -5, to_year: {}, language: "id&x=1", services: ["8", "666"], like: "<script>alert(1)</script>".repeat(20) },
};

function gemini(url, kepala, { contents }) {
  const teks = contents[0].parts[0].text;
  appendFileSync(process.env.UJI_LOG_AI, `${JSON.stringify({ teks, kunci: kepala.get("x-goog-api-key"), url: String(url) })}\n`);
  const kirim = (isi) => jawab({ candidates: [{ content: { parts: [{ text: typeof isi === "string" ? isi : JSON.stringify(isi) }] } }] });
  if (teks.includes("habis")) return jawab({}, 429);
  if (teks.includes("server mati")) return jawab({}, 503);
  if (teks.includes("rusak")) return kirim("bukan json {");
  if (!teks.startsWith("{")) return kirim({ ...KOSONG, ...MAKSUD[Object.keys(MAKSUD).find((kata) => teks.includes(kata))] });

  const { wish, films } = JSON.parse(teks);
  if (wish.includes("gagalpilih")) return jawab({}, 429);
  if (wish.includes("ngawur")) return kirim({ picks: [{ no: 999, reason: "karangan" }, { no: "x", reason: "y" }, { no: -3, reason: "z" }, { no: 1, reason: "<img src=x onerror=alert(1)>" }, { no: 1, reason: "dobel" }] });
  return kirim({ picks: films.slice(0, 3).map(({ no }) => ({ no, reason: `Alasan nomor ${no}.` })) });
}

// ---------- Redis ----------

/** Membaca satu jawaban Redis (RESP2). Mengembalikan [nilai, posisi berikutnya], atau null bila datanya belum lengkap. */
function baca(data, mulai = 0) {
  const akhir = data.indexOf("\r\n", mulai);
  if (akhir < 0) return null;
  const jenis = String.fromCharCode(data[mulai]);
  const isi = data.toString("utf8", mulai + 1, akhir);
  let posisi = akhir + 2;
  if (jenis === "+") return [isi, posisi];
  if (jenis === "-") return [new Error(isi), posisi];
  if (jenis === ":") return [Number(isi), posisi];
  const panjang = Number(isi);
  if (panjang < 0) return [null, posisi];
  if (jenis === "$") return data.length < posisi + panjang + 2 ? null : [data.toString("utf8", posisi, posisi + panjang), posisi + panjang + 2];
  const daftar = [];
  for (let i = 0; i < panjang; i++) {
    const satu = baca(data, posisi);
    if (!satu) return null;
    daftar.push(satu[0]);
    posisi = satu[1];
  }
  return [daftar, posisi];
}

const tulis = (perintah) => `*${perintah.length}\r\n${perintah.map((x) => `$${Buffer.byteLength(String(x))}\r\n${x}\r\n`).join("")}`;

/** Upstash menerima perintah lewat HTTP; di sini perintahnya dijalankan di Redis sungguhan, termasuk skrip Lua. */
async function database(perintah) {
  if (perintah.includes(`bareng:${RUANG_RUSAK}`)) return jawab({ error: "database mati" }, 500);
  const { protocol, hostname, port, username, password } = new URL(process.env.REDIS_URL);
  const hasil = await new Promise((selesai, gagal) => {
    const kabel = (protocol === "rediss:" ? tls : net).connect({ host: hostname, port: Number(port || 6379), servername: hostname });
    const antre = password ? [["AUTH", username || "default", decodeURIComponent(password)], perintah] : [perintah];
    let data = Buffer.alloc(0);
    kabel.on("error", gagal);
    kabel.on("data", (potongan) => {
      data = Buffer.concat([data, potongan]);
      for (let satu = baca(data); satu; satu = baca(data)) {
        data = data.subarray(satu[1]);
        antre.shift();
        if (antre.length > 0 && !(satu[0] instanceof Error)) continue;
        kabel.end();
        return selesai(satu[0]);
      }
    });
    kabel.write(antre.map(tulis).join(""));
  });
  return hasil instanceof Error ? jawab({ error: hasil.message }, 400) : jawab({ result: hasil });
}
