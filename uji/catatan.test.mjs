import assert from "node:assert/strict";
import { test } from "node:test";
import { addEpisodes, dayOf, isDay, monthsOf, report } from "../src/lib/log.ts";
import { buka, kirim } from "./bantu.mjs";
import { cariFilm, cariSerial } from "./data.mjs";

const film = (id, isi) => ({ id, title: `Film ${id}`, year: "2020", poster: null, runtime: 100, seen: true, ...isi });
const FILM = [
  film(1, { watched: "2026-12-02" }), film(2, { watched: "2026-12-20", runtime: null }), film(3, { watched: "2026-11-30" }),
  film(4, {}), film(5, { seen: false, watched: "2026-12-05" }), film(6, { watched: "2025-12-31" }),
];
const SERIAL = [{ id: 1, log: [["2026-11", 2, 90], ["2026-12", 5, 230]] }, { id: 2, log: [["2026-12", 7, 150]] }, { id: 3 }];

test("catatan: isi satu bulan dan satu tahun", () => {
  assert.deepEqual(monthsOf(FILM, SERIAL), ["2026-12", "2026-11", "2025-12"]);
  const desember = report(FILM, SERIAL, "2026-12");
  assert.deepEqual([desember.films.map((f) => f.id), desember.series.map((s) => s.entry.id)], [[2, 1], [2, 1]]);
  assert.deepEqual([desember.episodes, desember.minutes], [12, 100 + 230 + 150]);
  const setahun = report(FILM, SERIAL, "2026");
  assert.deepEqual([setahun.films.length, setahun.episodes, setahun.minutes], [3, 14, 200 + 90 + 230 + 150]);
});

test("catatan: episode di bulan yang sama dijumlahkan", () => {
  const awal = addEpisodes(undefined, "2026-11", 2, 90);
  assert.deepEqual(addEpisodes(addEpisodes(awal, "2026-12", 1, 40), "2026-12", 2, 85), [["2026-11", 2, 90], ["2026-12", 3, 125]]);
  assert.deepEqual(awal, [["2026-11", 2, 90]], "catatan lama tidak boleh berubah, supaya bisa diurungkan");
});

test("catatan: tanggal mengikuti jam pengguna, yang tidak ada ditolak", () => {
  assert.equal(dayOf(new Date(2026, 0, 5, 23, 59).getTime()), "2026-01-05");
  assert.deepEqual(["2028-02-29", "2026-02-29", "2026-12-1", "0202-01-01", "", null].map(isDay), [true, false, false, false, false, false]);
});

test("genre terbanyak: yang muncul di paling sedikit dua judul", async () => {
  const [film, series] = [[1, 2, 3, 4, 5, 6, 7, 8], [1, 2, 3]];
  const { status, isi } = await kirim("/api/genres", { lang: "id", film: [...film, 999_999_999], series });
  assert.ok(status === 200 && isi.length > 0 && isi.length <= 3 && isi.every((nama) => typeof nama === "string"));
  const banyak = [...film.map(cariFilm), ...series.map(cariSerial)].flatMap((x) => [...new Set(x.genre_ids)]);
  assert.ok(new Set(banyak).size < banyak.length);
  assert.deepEqual((await kirim("/api/genres", { lang: "id", film: [1], series: [] })).isi, []);
});

test("genre menolak kiriman ngawur, dan halaman catatan terbuka", async () => {
  const ngawur = [{ lang: "x", film: [], series: [] }, { lang: "id", film: ["1"], series: [] }, { lang: "id", film: [], series: Array(41).fill(1) }, { lang: "id", film: [] }, "{"];
  assert.deepEqual(await Promise.all(ngawur.map(async (isi) => (await kirim("/api/genres", isi)).status)), Array(5).fill(400));
  const [id, en] = await Promise.all(["/id/watchlist/log", "/en/watchlist/log"].map((alamat) => buka(alamat)));
  assert.match(id.html, /<title>Catatan tontonan/);
  assert.match(en.html, /<title>Watch log/);
});
