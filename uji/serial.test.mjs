import assert from "node:assert/strict";
import { test } from "node:test";
import { buka, idPilihan, kirim, pilihan } from "./bantu.mjs";
import { cariSerial, hari } from "./data.mjs";

for (const menit of [60, 120, 180]) {
  test(`episode yang muat dalam ${menit} menit dihitung benar`, async () => {
    const daftar = pilihan(await buka(`/id/series?time=${menit}`));
    assert.ok(daftar.length >= 5, `hanya ${daftar.length} serial`);
    for (const { id, runtime, plan } of daftar) {
      let [jumlah, total] = [0, 0];
      for (const e of cariSerial(id).musim.flat()) {
        if (total + e.runtime > menit) break;
        total += e.runtime;
        jumlah++;
      }
      assert.deepEqual({ id, jumlah: plan.count, total: runtime }, { id, jumlah, total });
    }
  });
}

test("waktu dan layanan diingat, serial yang diikuti dilewati", async () => {
  const [awal, singkat, netflix] = await Promise.all([buka("/id/series"), buka("/id/series", { cookie: "waktu-serial=60" }), buka("/id/series", { cookie: "layanan=8" })]);
  assert.ok(pilihan(singkat).length > 0 && pilihan(singkat).every((p) => p.runtime <= 60));
  assert.ok(pilihan(netflix).length > 0 && pilihan(netflix).every((p) => p.services.includes("Netflix")));
  const tiga = idPilihan(awal).slice(0, 3);
  const sisa = idPilihan(await buka("/id/series", { cookie: `lewati-serial=${tiga.join(".")}` }));
  assert.ok(sisa.length >= 5 && !sisa.some((id) => tiga.includes(id)));
});

test("selera serial: yang mirip didahulukan dan pilihan lain tetap dipatuhi", async () => {
  const cookie = "suka-serial=2; lewati-serial=2";
  const [biasa, selera, berikut, singkat, netflix, film] = (await Promise.all([
    buka("/id/series"), buka("/id/series", { cookie }), buka("/id/series?set=1", { cookie }), buka("/id/series?time=60", { cookie }), buka("/id/series?on=8", { cookie }), buka("/id", { cookie }),
  ])).map(pilihan);
  assert.ok(biasa.every((p) => !p.reason) && film.every((p) => !p.reason), "ada alasan padahal belum ada penilaian");
  assert.equal(selera[0].reason, "Karena kamu suka Serial Uji 2.");
  assert.ok(selera.length <= 10 && new Set(selera.map((p) => p.id)).size === selera.length);
  assert.ok(!selera.some((p) => p.id === 2 || berikut.some((q) => q.id === p.id)), "serial berulang");
  assert.ok(singkat.length > 0 && singkat.every((p) => p.runtime <= 60));
  assert.ok(netflix.length > 0 && netflix.every((p) => p.services.includes("Netflix")));
  // Rencana episodenya sama, entah serialnya datang dari selera atau dari yang populer.
  for (const { id, runtime, plan } of selera) assert.equal(runtime, cariSerial(id).musim.flat().slice(0, plan.count).reduce((jumlah, e) => jumlah + e.runtime, 0));
});

test("selera serial: kurang suka menurunkan serial segenre, dan penilaian ngawur diabaikan", async () => {
  const biasa = idPilihan(await buka("/id/series"));
  const tolak = biasa[0];
  const segenre = (id) => cariSerial(id).genre_ids.some((g) => cariSerial(tolak).genre_ids.includes(g));
  const urutan = idPilihan(await buka("/id/series", { cookie: `kurang-serial=${tolak}; lewati-serial=${tolak}` }));
  assert.ok(!segenre(urutan[0]) && urutan.length >= 5);
  assert.deepEqual(idPilihan(await buka("/id/series", { cookie: "suka-serial=<x>.-1.999999999; kurang-serial=abc" })), biasa);
});

test("halaman serial lengkap", async () => {
  const [tayang, inggris, panjang, asing] = await Promise.all(["/id/series/501", "/en/series/501", "/id/series/503", "/id/series/999999999"].map((a) => buka(a)));
  for (const isi of ["Serial Tayang", "Sampai episode mana?", 'href="/id/person/525"']) assert.ok(tayang.html.includes(isi), `tidak ada: ${isi}`);
  const tanggal = (bahasa) => new Intl.DateTimeFormat(bahasa, { dateStyle: "long", timeZone: "UTC" }).format(new Date(hari(7)));
  assert.ok(tayang.html.includes(tanggal("id")), "tanggal tayang berikutnya tidak tampil");
  assert.ok(inggris.html.includes(tanggal("en")));
  assert.ok(panjang.html.includes("Tampilkan semua"));
  assert.match(asing.html, /Halaman tidak ditemukan/);
});

test("daftar episode: hanya yang sudah tayang, durasi kosong diperkirakan", async () => {
  const musim = async (alamat) => { const { status, html } = await buka(`/api/series/${alamat}`); return status === 200 ? JSON.parse(html) : status; };
  assert.deepEqual((await musim("501/2")).map((e) => e.n), [1, 2, 3]);
  assert.deepEqual((await musim("502/1")).map((e) => e.minutes), Array(8).fill(50));
  assert.deepEqual([await musim("501/9"), await musim("x/1")], [404, 404]);
});

test("kabar episode baru", async () => {
  const cek = async (id, season, episode) => (await kirim("/api/episodes", { list: [{ id, season, episode }] })).isi[0];
  assert.deepEqual(await cek(501, 2, 4), { id: 501, ended: false, next: null }, "episode yang belum tayang dianggap baru");
  assert.deepEqual(await cek(501, 2, 3), { id: 501, ended: false, next: { season: 2, episode: 3, ahead: [47] } });
  assert.deepEqual((await cek(501, 1, 5)).next, { season: 2, episode: 1, ahead: [45, 46, 47] });
  assert.deepEqual(await cek(502, 2, 7), { id: 502, ended: true, next: null });
  assert.deepEqual(await cek(999_999_998, 1, 1), { id: 999_999_998, ended: true, next: null });
});

test("kabar episode baru menolak kiriman ngawur", async () => {
  const satu = { id: 501, season: 1, episode: 1 };
  const buruk = [{ list: Array(80).fill(satu) }, { list: [{ ...satu, id: "1" }] }, { list: [null] }, { list: [{ ...satu, season: -1 }] }, {}, "{"];
  for (const isi of buruk) assert.equal((await kirim("/api/episodes", isi)).status, 400, JSON.stringify(isi).slice(0, 60));
  assert.equal((await kirim("/api/episodes", { list: [] }, { "content-type": "text/plain" })).status, 400);
});
