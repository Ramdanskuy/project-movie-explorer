import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buatRuang, ip, tanpaRedis, teman } from "./bantu.mjs";
import { cariSerial } from "./data.mjs";

const muat = (id, menit) => {
  let [jumlah, total] = [0, 0];
  for (const { runtime } of cariSerial(id).musim.flat()) {
    if (total + runtime > menit) break;
    total += runtime;
    jumlah++;
  }
  return jumlah;
};
/** Judul di ruang beserta rencana episodenya, dibaca dari data yang dikirim ke browser. */
const isiRuang = ({ html }, nama) => JSON.parse(html.replace(/\\"/g, '"').replace(/\\\\/g, "\\").match(new RegExp(`"${nama}":(\\[.*?\\]),"${nama === "films" ? "extra" : "lang"}"`, "s"))[1]);

describe("nonton bareng untuk serial", { skip: tanpaRedis, concurrency: true }, () => {
  test("ruangnya berisi serial, dengan jumlah episode menurut waktu pembuat ruang", async () => {
    const { kode, ids } = await buatRuang(ip(), "/id/series?time=60");
    // Waktu milik teman tidak boleh mengubah hitungan ruang.
    const a = teman("waktu-serial=180");
    await a.pilih(kode, [ids[1]]);
    const [id, en] = await Promise.all([a.buka(`/id/together/${kode}`), a.buka(`/en/together/${kode}`)]);
    const serial = isiRuang(id, "films");
    assert.deepEqual(serial.map((s) => s.id), ids);
    for (const s of serial) assert.deepEqual([s.title, s.plan.count], [`Serial Uji ${s.id}`, muat(s.id, 60)]);
    assert.match(id.html, /<meta property="og:title" content="Pilih serial bareng"/);
    assert.ok(id.html.includes("untuk waktu 1 jam") && id.html.includes(`href="/id/series/${ids[1]}"`) && !id.html.includes(`href="/id/film/`));
    assert.ok(en.html.includes("Mark every series") && en.html.includes("for 1 hour"));
    assert.deepEqual((await teman().lihat(kode)).isi, { others: { [ids[1]]: 1 }, voters: 1, tastes: 0, extra: [] });
  });

  test("selera serial dipakai, dan selera film tidak ikut tercampur", async () => {
    const { kode, ids } = await buatRuang(ip(), "/id/series?on=8,489&time=60");
    assert.equal((await teman("suka=2.5; lewati=2.5").ikut(kode)).status, 422, "selera film dianggap selera serial");
    const [a, b] = [teman("suka-serial=2.5; lewati-serial=2.5.30; suka=9"), teman("suka-serial=9; kurang-serial=11; lewati-serial=9.11.31")];
    await a.ikut(kode);
    const { extra, tastes } = (await b.ikut(kode)).isi;
    assert.ok(tastes === 2 && extra.length > 0 && extra.length <= 5);
    for (const id of extra) {
      assert.ok(["Netflix", "Vidio"].includes(cariSerial(id).tawaran.flatrate?.[0].provider_name) && muat(id, 60) > 0, `serial ${id} melanggar pilihan`);
      assert.ok(![...ids, 2, 5, 9, 11, 30, 31].includes(id), `serial ${id} sudah ada atau sudah dilewati`);
    }
    const halaman = await a.buka(`/id/together/${kode}`);
    assert.deepEqual(isiRuang(halaman, "extra").map((s) => [s.id, s.plan.count]), extra.map((id) => [id, muat(id, 60)]));
    assert.match(halaman.html, /Dipilih karena Serial Uji (2|5|9)/);
  });

  test("tanpa penilaian memakai serial yang ditandai, dan ruang film tetap berisi film", async () => {
    const [{ kode, ids }, film] = await Promise.all([buatRuang(ip(), "/id/series"), buatRuang()]);
    const baru = teman();
    assert.equal((await baru.ikut(kode)).status, 422);
    await baru.pilih(kode, [ids[0]]);
    assert.ok((await baru.buka(`/id/together/${kode}`)).html.includes("Kamu belum menilai serial"));
    assert.equal((await baru.ikut(kode)).status, 200);
    const { html } = await teman().buka(`/id/together/${film.kode}`);
    assert.ok(html.includes("Pilih film bareng") && html.includes("Film Uji") && !html.includes("Serial Uji") && !html.includes("Jumlah episodenya"));
  });
});
