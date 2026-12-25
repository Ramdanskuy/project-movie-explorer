import assert from "node:assert/strict";
import { test } from "node:test";
import { bagian, buka, isiBagian, kartu } from "./bantu.mjs";
import { cariFilm, PEMERAN, PEMUSIK, SUTRADARA } from "./data.mjs";

const isi = (halaman, nama, jenis) => [...new Set(kartu(isiBagian(halaman, nama), jenis))];

test("sutradara: bidang utama dulu, tanpa judul berulang", async () => {
  const h = await buka(`/id/person/${SUTRADARA}`);
  assert.deepEqual(bagian(h).filter((b) => !["malam-ini", "tentang"].includes(b)), ["directing", "acting", "writing", "producing"]);
  assert.deepEqual(isi(h, "directing"), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  assert.deepEqual(isi(h, "writing"), [13]);
  assert.deepEqual(isi(h, "producing"), [14]);
  assert.ok(h.html.includes("English biography of Sari."));
});

test("bisa ditonton malam ini: bukan sewaan, bukan yang hanya diproduseri, bukan yang sudah ditonton", async () => {
  const alamat = `/id/person/${SUTRADARA}`;
  const malam = isi(await buka(alamat), "malam-ini");
  assert.ok(malam.length > 0 && malam.every((id) => cariFilm(id).tawaran.flatrate));
  assert.ok(!malam.includes(14));
  assert.ok(!isi(await buka(alamat, { cookie: `lewati=${malam[0]}` }), "malam-ini").includes(malam[0]));
  const vidio = isi(await buka(alamat, { cookie: "layanan=489" }), "malam-ini");
  assert.equal(cariFilm(vidio[0]).tawaran.flatrate[0].provider_name, "Vidio", "layanan sendiri tidak didahulukan");
});

test("pemeran: bintang tamu di bawah, tampil sebagai diri sendiri tidak dihitung", async () => {
  const h = await buka(`/id/person/${PEMERAN}?work=acting`);
  assert.equal(isi(h, "acting").length, 30);
  assert.deepEqual(isi(h, "acting", "series"), [1]);
  assert.match(h.html, /sebagai Tokoh 21/);
  assert.ok(h.html.includes("Biografi Budi."));
  assert.ok(!isi(await buka(`/id/person/${PEMERAN}`), "acting", "series").includes(1), "bintang tamu ada di sepuluh teratas");
  const tahun = isi(await buka(`/id/person/${PEMERAN}?work=acting&sort=baru`), "acting").map((id) => cariFilm(id).release_date);
  assert.deepEqual(tahun, [...tahun].sort().reverse());
});

test("bidang musik dan alamat ngawur", async () => {
  assert.deepEqual(isi(await buka(`/id/person/${PEMUSIK}`), "other"), [1, 2, 3, 4]);
  assert.equal((await buka(`/id/person/${SUTRADARA}?work=zzz&sort=<x>`)).status, 200);
  for (const id of ["abc", "999999999"]) assert.match((await buka(`/id/person/${id}`)).html, /Halaman tidak ditemukan/);
});

test("cari nama orang tanpa menampilkan yang tidak punya karya", async () => {
  const h = await buka("/id/explore?q=sari");
  assert.match(isiBagian(h, "orang"), /Sari Sutradara/);
  assert.ok(!h.html.includes("Sari Tanpa Karya"));
});
