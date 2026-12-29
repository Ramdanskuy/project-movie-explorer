import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { buka, idPilihan, kartu, pilihan } from "./bantu.mjs";
import { cariFilm, hari, RAHASIA } from "./data.mjs";

test("bahasa mengikuti browser", async () => {
  const [en, lain, asing] = await Promise.all([buka("/", { "accept-language": "en-GB" }), buka("/", { "accept-language": "fr" }), buka("/xx/film/1")]);
  assert.match(en.headers.get("location"), /\/en$/);
  assert.match(lain.headers.get("location"), /\/id$/);
  assert.equal(asing.status, 307);
});

test("Malam ini: hanya film yang bisa langsung diputar", async () => {
  const daftar = pilihan(await buka("/id"));
  assert.ok(daftar.length >= 5, `hanya ${daftar.length} film`);
  for (const { id, services } of daftar) {
    assert.ok(cariFilm(id).tawaran.flatrate, `film ${id} hanya bisa disewa`);
    assert.ok(services.length > 0);
  }
});

for (const menit of [90, 120, 150]) {
  test(`Malam ini: batas ${menit} menit dipatuhi`, async () => {
    const daftar = pilihan(await buka(`/id?time=${menit}`));
    assert.ok(daftar.length > 0);
    for (const { id, runtime } of daftar) {
      assert.equal(runtime, cariFilm(id).runtime);
      assert.ok(runtime <= menit, `film ${id} berdurasi ${runtime} menit`);
    }
  });
}

test("Malam ini: durasi versi rilis lain tidak menipu", async () => {
  assert.ok(idPilihan(await buka("/id")).includes(901));
  assert.ok(!idPilihan(await buka("/id?time=90")).includes(901));
});

test("Malam ini: suasana menyaring genre", async () => {
  const daftar = idPilihan(await buka("/id?mood=tegang"));
  assert.ok(daftar.length > 0);
  assert.notDeepEqual(daftar, idPilihan(await buka("/id")));
});

test("layanan diingat, dan tautan mengalahkan ingatan", async () => {
  const cookie = "layanan=8";
  const [ingat, tautan, semua, tanpa] = await Promise.all([buka("/id", { cookie }), buka("/id?on=489", { cookie }), buka("/id?on=semua", { cookie }), buka("/id")]);
  const layanan = (halaman) => [...new Set(pilihan(halaman).flatMap((p) => p.services))];
  assert.deepEqual(layanan(ingat), ["Netflix"]);
  assert.deepEqual(layanan(tautan), ["Vidio"]);
  assert.deepEqual(idPilihan(semua), idPilihan(tanpa));
});

test("film yang sudah ditonton dilewati dan daftarnya tetap terisi", async () => {
  const awal = idPilihan(await buka("/id"));
  const [tiga, habis, baru] = await Promise.all([
    buka("/id", { cookie: `lewati=${awal.slice(0, 3).join(".")}` }), buka("/id", { cookie: `lewati=${awal.join(".")}` }), buka("/id?set=1"),
  ]).then((semua) => semua.map(idPilihan));
  assert.ok(tiga.length >= 5 && !tiga.some((id) => awal.slice(0, 3).includes(id)));
  assert.ok(habis.length >= 5 && !habis.some((id) => awal.includes(id)));
  assert.ok(baru.length >= 5 && !baru.some((id) => awal.includes(id)), "pilihan baru mengulang film");
});

test("selera: yang mirip kesukaan didahulukan beserta alasannya", async () => {
  const cookie = "suka=2; lewati=2";
  const [biasa, selera, berikut] = (await Promise.all([buka("/id"), buka("/id", { cookie }), buka("/id?set=1", { cookie })])).map(pilihan);
  assert.ok(biasa.every((p) => !p.reason), "ada alasan padahal belum ada penilaian");
  assert.equal(selera[0].reason, "Karena kamu suka Film Uji 2.");
  assert.ok(selera[0].id <= 14, `film ${selera[0].id} tidak ada hubungannya dengan film 2`);
  assert.ok(selera.length <= 10 && new Set(selera.map((p) => p.id)).size === selera.length);
  assert.ok(!selera.some((p) => p.id === 2 || berikut.some((q) => q.id === p.id)), "film berulang");
});

test("selera tetap mematuhi waktu, layanan, dan suasana", async () => {
  const cookie = "suka=2.5.9; lewati=2.5.9";
  const [waktu, layanan, suasana] = (await Promise.all([buka("/id?time=90", { cookie }), buka("/id?on=489", { cookie }), buka("/id?mood=tegang", { cookie })])).map(pilihan);
  assert.ok(waktu.length > 0 && waktu.every((p) => p.runtime <= 90));
  assert.ok(layanan.length > 0 && layanan.every((p) => p.services.includes("Vidio")));
  assert.ok(suasana.length > 0 && suasana.every((p) => [53, 27].some((g) => cariFilm(p.id).genre_ids.includes(g))));
});

test("selera: kurang suka menurunkan film segenre, dan penilaian ngawur diabaikan", async () => {
  const biasa = idPilihan(await buka("/id"));
  const tolak = biasa[0];
  const segenre = (id) => cariFilm(id).genre_ids.some((g) => cariFilm(tolak).genre_ids.includes(g));
  const urutan = idPilihan(await buka("/id", { cookie: `kurang=${tolak}; lewati=${tolak}` }));
  assert.ok(!segenre(urutan[0]) && urutan.length >= 5);
  assert.deepEqual(idPilihan(await buka("/id", { cookie: "suka=<x>.-1.999999999; kurang=abc" })), biasa);
});

test("cookie dan parameter ngawur aman", async () => {
  const biasa = idPilihan(await buka("/id"));
  const rusak = await buka("/id", { cookie: "layanan=<x>.8a.999; lewati=abc..-1.NaN" });
  assert.deepEqual(idPilihan(rusak), biasa);
  for (const alamat of ["/id?time=7&mood=x&set=-9&on=,,", "/id/explore?genre=1&page=999&sort=aneh"]) assert.equal((await buka(alamat)).status, 200);
});

test("halaman film lengkap", async () => {
  const { html } = await buka("/id/film/2");
  for (const isi of ["Film Uji 2", "Sinopsis film 2.", 'href="/id/person/525"', "Catchplay", "trailer2"]) assert.ok(html.includes(isi), `tidak ada: ${isi}`);
  assert.match(html, /<title>Film Uji 2 \(1982\)/);
  assert.ok((await buka("/en/film/2")).html.includes("English overview 2."));
});

// Penjaga jatah cache ISR: lihat partialPrefetching di next.config.ts.
test("halaman yang tidak dibuat saat build tidak disimpan per alamat", async () => {
  await buka("/id/film/79");
  // Bila setelan itu menyala lagi, penyimpanannya berjalan di belakang layar sesudah kunjungan pertama.
  await new Promise((lanjut) => setTimeout(lanjut, 3000));
  const { headers, html } = await buka("/id/film/79");
  assert.ok(html.includes("Film Uji 79"));
  assert.equal(headers.get("x-nextjs-cache"), null);
  assert.match((await buka("/robots.txt")).html, /Disallow: \/\*\/film\//);
});

test("alamat yang tidak ada diberi tahu", async () => {
  for (const alamat of ["/id/film/999999999", "/id/film/abc"]) assert.match((await buka(alamat)).html, /Halaman tidak ditemukan/, alamat);
  // Teks halaman ini baru disusun di browser, jadi yang diperiksa statusnya.
  assert.equal((await buka("/id/tidak/ada")).status, 404);
});

test("Jelajah: urutan dan segera tayang", async () => {
  const baru = kartu((await buka("/id/explore?sort=baru")).html).map((id) => cariFilm(id).release_date);
  assert.ok(baru.length > 0 && baru[0] <= hari(0));
  assert.deepEqual(baru, [...baru].sort().reverse());
  assert.deepEqual(kartu((await buka("/id/explore?sort=segera")).html), [902]);
  const aksi = kartu((await buka("/id/explore?genre=28")).html);
  assert.ok(aksi.length > 0 && aksi.every((id) => cariFilm(id).genre_ids.includes(28)));
});

test("pencarian aman dari HTML di kata kunci maupun di judul", async () => {
  const [kata, judul] = await Promise.all([buka(`/id/explore?q=${encodeURIComponent("<img src=x onerror=alert(1)>")}`), buka("/id/explore?q=judul")]);
  assert.ok(!kata.html.includes("<img src=x"));
  assert.ok(kartu(judul.html).includes(903));
  assert.ok(!judul.html.includes("<b>tebal</b>"));
});

test("saran pencarian memuat film, serial, dan orang", async () => {
  const saran = async (q) => JSON.parse((await buka(`/api/suggest?lang=id&q=${encodeURIComponent(q)}`)).html);
  const campur = await saran("uji 3");
  assert.ok(campur.includes("Film Uji 3") && campur.includes("Serial Uji 3"), campur.join());
  assert.equal((await saran("sari sutradara"))[0], "Sari Sutradara");
  assert.deepEqual(await saran("x"), []);
});

test("kunci rahasia tidak sampai ke browser", async () => {
  const berkas = readdirSync(".next/static", { recursive: true, withFileTypes: true }).filter((f) => f.isFile()).map((f) => readFileSync(join(f.parentPath, f.name), "latin1"));
  assert.ok(berkas.length > 5);
  const halaman = await Promise.all(["/id", "/id/film/1", "/id/series", "/id/ask", "/id/watchlist"].map(async (a) => (await buka(a)).html));
  for (const nilai of Object.values(RAHASIA)) assert.ok(![...berkas, ...halaman].some((teks) => teks.includes(nilai)), "ada rahasia yang bocor");
});
