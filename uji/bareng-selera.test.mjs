import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { buatRuang, ip, tanpaRedis, teman } from "./bantu.mjs";
import { cariFilm } from "./data.mjs";

// Terpisah dari uji nonton bareng lain supaya keduanya berjalan bersamaan.
const berdua = () => [teman("suka=2.5; lewati=2.5.30"), teman("suka=9; kurang=11; lewati=9.11.31")];

describe("selera di nonton bareng", { skip: tanpaRedis, concurrency: true }, () => {
  test("film tambahan mematuhi pilihan pembuat ruang dan melewati yang sudah ditonton", async () => {
    const { kode, ids } = await buatRuang(ip(), "/id?on=8,489&time=120");
    const [a, b] = berdua();
    const sendiri = (await a.ikut(kode)).isi;
    assert.deepEqual([sendiri.tastes, sendiri.extra], [1, []], "satu orang belum bisa dicocokkan");
    const { extra, tastes } = (await b.ikut(kode)).isi;
    assert.ok(tastes === 2 && extra.length > 0 && extra.length <= 5 && new Set(extra).size === extra.length);
    for (const id of extra) {
      const film = cariFilm(id);
      assert.ok(film.runtime <= 120 && ["Netflix", "Vidio"].includes(film.tawaran.flatrate?.[0].provider_name), `film ${id} melanggar pilihan`);
      assert.ok(![...ids, 2, 5, 9, 11, 30, 31].includes(id), `film ${id} sudah ada atau sudah dilewati`);
    }
  });

  test("alasannya tampil, dan film yang sudah dipilih tidak hilang", async () => {
    const { kode } = await buatRuang();
    const [a, b] = berdua();
    await a.ikut(kode);
    const { extra } = (await b.ikut(kode)).isi;
    const { html } = await a.buka(`/id/together/${kode}`);
    assert.ok(html.includes("Cocok untuk kalian") && html.includes("Selera 2 orang sudah digabungkan."));
    assert.match(html, /Dipilih karena Film Uji (2|5|9)/);
    assert.match((await b.buka(`/en/together/${kode}`)).html, /Picked because of Film Uji (2|5|9)/);
    assert.ok(!html.includes(b.cookie().slice(6)));

    await a.pilih(kode, [extra.at(-1)]);
    const lanjut = (await teman("suka=16.17").ikut(kode)).isi;
    assert.ok(lanjut.tastes === 3 && lanjut.extra.includes(extra.at(-1)) && lanjut.extra.length <= 5);
    assert.equal(lanjut.others[extra.at(-1)], 1);
  });

  test("tanpa penilaian memakai film yang ditandai, dan yang masuk bersamaan tidak hilang", async () => {
    const { kode, ids } = await buatRuang();
    const baru = teman();
    assert.equal((await baru.ikut(kode)).status, 422, "belum ada selera sama sekali");
    await baru.pilih(kode, [ids[0]]);
    assert.ok((await baru.buka(`/id/together/${kode}`)).html.includes("judulnya bisa terlihat oleh yang lain"));
    assert.equal((await baru.ikut(kode)).status, 200);
    const status = await Promise.all([2, 5, 9, 14, 17, 20, 23].map(async (id) => (await teman(`suka=${id}; lewati=${id}`).ikut(kode)).status));
    assert.deepEqual(status, Array(7).fill(200));
    const { tastes, voters, extra } = (await teman().lihat(kode)).isi;
    assert.ok(tastes === 8 && voters === 1 && ![2, 5, 9, 14, 17, 20, 23].some((id) => extra.includes(id)));
    assert.equal((await teman("suka=26").ikut(kode)).status, 409, "paling banyak delapan orang");
    assert.equal((await teman("suka=2").ikut("aaaaaaaa")).status, 404);
  });
});
