import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { buka, idPilihan, pilihan } from "./bantu.mjs";
import { cariFilm, ORANG, RAHASIA, SUTRADARA } from "./data.mjs";

const akses = `akses=${createHash("sha256").update(RAHASIA.kode).digest("hex")}`;
const tanya = (teks, { cookie = akses, tambahan = "" } = {}) => buka(`/id/ask?q=${encodeURIComponent(teks)}${tambahan}`, { cookie });
const panggilan = () => readFileSync(process.env.UJI_LOG_AI, "utf8").trim().split("\n").filter(Boolean).map((baris) => JSON.parse(baris));

test("tanpa kode: terkunci dan AI tidak dipanggil", async () => {
  const [beranda, kosong, salah] = await Promise.all([buka("/id"), tanya("rahasia-tanpa-kode", { cookie: "" }), tanya("rahasia-tanpa-kode", { cookie: `akses=${"0".repeat(64)}` })]);
  assert.ok(!beranda.html.includes('id="maunya"'));
  for (const h of [kosong, salah]) assert.ok(h.html.includes('id="kode"') && !h.html.includes('id="maunya"'));
  assert.ok(!panggilan().some((p) => p.teks.includes("rahasia-tanpa-kode")));
  assert.ok((await buka("/id", { cookie: akses })).html.includes('id="maunya"'));
});

test("permintaan menjadi tiga film yang memenuhi syarat", async () => {
  const [keluarga, mirip, indonesia, netflix, sutradara] = (await Promise.all([
    tanya("film keluarga"), tanya("mirip film itu"), tanya("film indonesia"), tanya("ada di netflix", { cookie: `${akses}; layanan=489` }), tanya("karya sutradara itu"),
  ])).map(pilihan);
  for (const daftar of [keluarga, mirip, indonesia, netflix, sutradara]) assert.equal(daftar.length, 3);
  assert.ok(keluarga.every((p) => p.runtime <= 120 && p.reason && ![27, 53, 80].some((g) => cariFilm(p.id).genre_ids.includes(g))));
  assert.ok(mirip.every((p) => p.id !== 20 && p.runtime <= 150));
  assert.ok(indonesia.every((p) => cariFilm(p.id).original_language === "id"));
  assert.ok(netflix.every((p) => p.services.includes("Netflix") && Number(p.year) >= 2000), "layanan yang disebut kalah dari yang diingat");
  const karya = ORANG.find((o) => o.id === SUTRADARA);
  assert.ok(sutradara.every((p) => [...karya.crew, ...karya.cast].some((k) => k.id === p.id)));
});

test("judul kesukaan hanya ikut saat memilih, bukan saat membaca permintaan", async () => {
  const kiriman = async (teks, cookie) => {
    assert.equal(pilihan(await tanya(teks, { cookie: `${akses}; ${cookie}` })).length, 3);
    const [permintaan, ...memilih] = panggilan().filter((p) => p.teks.includes(teks)).map((p) => p.teks);
    assert.equal(permintaan, teks);
    return JSON.parse(memilih[0]);
  };
  const ada = await kiriman("film keluarga kesukaan", "suka=2.5; kurang=7; suka-serial=1");
  assert.deepEqual([ada.liked, ada.disliked], [["Film Uji 2", "Film Uji 5"], ["Film Uji 7"]]);
  const ngawur = await kiriman("film keluarga biasa", "suka=<x>.-1.999999999");
  assert.deepEqual([ngawur.liked, ngawur.disliked], [[], []]);
});

test("saran lain tidak mengulang", async () => {
  const awal = idPilihan(await tanya("film keluarga"));
  const lain = idPilihan(await tanya("film keluarga", { tambahan: `&not=${awal.join(".")}` }));
  assert.ok(lain.length > 0 && !lain.some((id) => awal.includes(id)));
});

test("jawaban AI yang ngawur disaring", async () => {
  const h = await tanya("jawab ngawur");
  assert.equal(new Set(idPilihan(h)).size, 3);
  assert.ok(idPilihan(h).every(cariFilm));
  assert.ok(!h.html.includes("<img src=x") && !h.html.includes("<script>alert(1)"));
});

test("AI gagal: pesannya jelas dan film tetap ada", async () => {
  const pesan = { "jatah habis": "Jatah AI sudah habis", "server mati": "AI tidak menjawab", "json rusak": "AI tidak menjawab", "cuaca hari ini": "Belum paham maksudnya", "orang asing": "Tidak ada film yang cocok" };
  await Promise.all(Object.entries(pesan).map(async ([teks, isi]) => assert.ok((await tanya(teks)).html.includes(isi), teks)));
  const tanpaAlasan = pilihan(await tanya("keluarga gagalpilih"));
  assert.ok(tanpaAlasan.length === 3 && tanpaAlasan.every((p) => !p.reason));
});

test("kunci Gemini hanya dikirim lewat header", async () => {
  await tanya("film keluarga");
  for (const { kunci, url } of panggilan()) {
    assert.equal(kunci, RAHASIA.gemini);
    assert.ok(!url.includes(RAHASIA.gemini));
  }
});
