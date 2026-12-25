import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import { buka, ip, kirim, tanpaRedis, URL_UJI } from "./bantu.mjs";
import { RUANG_RUSAK } from "./data.mjs";

/** Satu teman dengan cookie sendiri. */
function teman() {
  let cookie = "";
  return {
    lihat: (kode) => kirim(`/api/together/${kode}`, undefined, { method: "GET", cookie }),
    buka: (alamat) => buka(alamat, { cookie }),
    cookie: () => cookie,
    async pilih(kode, ids) {
      const jawaban = await kirim(`/api/together/${kode}`, typeof ids === "string" ? ids : { ids }, { cookie });
      cookie = jawaban.headers.getSetCookie()[0]?.split(";")[0] ?? cookie;
      return jawaban;
    },
  };
}

/** Menekan tombol "ajak" seperti browser tanpa JavaScript. */
async function buatRuang(alamatIp = ip()) {
  const form = (await buka("/id")).html.match(/<form[\s\S]*?<\/form>/g).find((f) => f.includes('name="ids"'));
  const isi = new FormData();
  for (const [masukan] of form.matchAll(/<input[^>]*>/g)) {
    const ambil = (nama) => masukan.match(new RegExp(`${nama}="([^"]*)"`))?.[1].replace(/&quot;/g, '"').replace(/&amp;/g, "&");
    if (ambil("name")) isi.append(ambil("name"), ambil("value") ?? "");
  }
  const res = await fetch(`${URL_UJI}/id`, { method: "POST", body: isi, redirect: "manual", headers: { origin: URL_UJI, "x-forwarded-for": alamatIp } });
  return { kode: res.headers.get("location")?.split("/").pop(), ids: isi.get("ids").split(".").map(Number) };
}

describe("nonton bareng", { skip: tanpaRedis }, () => {
  let kode, ids;
  before(async () => { ({ kode, ids } = await buatRuang()); });

  test("ruang baru dan pratinjaunya", async () => {
    assert.match(kode, /^[a-z2-9]{8}$/);
    const { html } = await buka(`/id/together/${kode}`);
    assert.ok(html.includes("Mau nonton yang mana?") && html.includes("Belum ada yang memilih"));
    assert.match(html, /<meta property="og:title" content="Pilih film bareng"/);
    assert.match(html, /noindex/);
  });

  test("suara dihitung, bisa diganti, dan tidak membuka identitas", async () => {
    const [a, b, c] = [teman(), teman(), teman()];
    await a.pilih(kode, [ids[0], ids[1]]);
    await Promise.all([b.pilih(kode, [ids[1]]), c.pilih(kode, [ids[1], ids[2]])]);
    assert.deepEqual((await a.lihat(kode)).isi, { others: { [ids[1]]: 2, [ids[2]]: 1 }, voters: 2 });
    await a.pilih(kode, [ids[2]]);
    assert.deepEqual((await b.lihat(kode)).isi, { others: { [ids[1]]: 1, [ids[2]]: 2 }, voters: 2 });
    await a.pilih(kode, [999_999_999, ids[0], ids[0]]);
    assert.deepEqual((await b.lihat(kode)).isi.others, { [ids[0]]: 1, [ids[1]]: 1, [ids[2]]: 1 });
    const { html } = await b.buka(`/id/together/${kode}`);
    assert.match(html, new RegExp(`initialMine\\\\?":\\[${ids[1]}\\]`));
    assert.ok(!html.includes(a.cookie().slice(6)));
    await Promise.all([a, b, c].map((t) => t.pilih(kode, [])));
    assert.equal((await teman().lihat(kode)).isi.voters, 0);
  });

  test("paling banyak 50 pemilih", async () => {
    const { kode, ids } = await buatRuang();
    const pertama = teman();
    await pertama.pilih(kode, [ids[0]]);
    const status = await Promise.all(Array.from({ length: 52 }, async () => (await teman().pilih(kode, [ids[0]])).status));
    assert.deepEqual([200, 409].map((s) => status.filter((x) => x === s).length), [49, 3]);
    assert.equal((await pertama.pilih(kode, [ids[1]])).status, 200, "yang sudah ikut tidak bisa mengganti pilihan");
  });

  test("kode atau isi ngawur ditolak, database mati tidak merusak beranda", async () => {
    const t = teman();
    const status = await Promise.all([t.lihat("aaaaaaaa"), t.pilih("aaaaaaaa", [1]), t.pilih(kode, "rusak"), t.pilih(kode, { ids: "x" }), t.lihat(RUANG_RUSAK), t.pilih(RUANG_RUSAK, [1])]);
    assert.deepEqual(status.map((s) => s.status), [404, 404, 400, 400, 503, 503]);
    assert.ok((await buka("/id/together/aaaaaaaa")).html.includes("Ruangnya sudah ditutup"));
  });

  test("satu alamat IP dibatasi 20 ruang per jam", async () => {
    const alamat = ip();
    const kodeRuang = await Promise.all(Array.from({ length: 22 }, async () => (await buatRuang(alamat)).kode));
    assert.equal(kodeRuang.filter(Boolean).length, 20);
  });
});
