import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, describe, test } from "node:test";
import { hari, RUANG_RUSAK } from "./data.mjs";
import { ip, isiGrup, kirim, tanpaRedis, teman } from "./bantu.mjs";
import { redis } from "./redis.mjs";

/** Menjalankan alat pemilik seperti `npm run ...`, tetapi dengan database uji. */
const alat = (...argumen) => new Promise((selesai) =>
  execFile(process.execPath, [`--import=${new URL("./tiruan.mjs", import.meta.url)}`, "alat/database.mjs", ...argumen], (error, keluar, galat) => selesai({ kode: error?.code ?? 0, teks: keluar + galat })));

describe("cadangan", { skip: tanpaRedis }, () => {
  const folder = mkdtempSync(join(tmpdir(), "uji-cadangan-"));
  after(() => rmSync(folder, { recursive: true, force: true }));

  test("daftar yang hilang bisa dikembalikan, yang masih ada tidak disentuh", async () => {
    const [akun, kode, utuh] = Array.from({ length: 3 }, () => { const kunci = randomUUID(); return { ...isiGrup(kunci), nama: `sinkron:${createHash("sha256").update(kunci).digest("hex")}` }; });
    try {
      const catatan = Array.from({ length: 700 }, (_, i) => [`f:${i + 1}`, `{"t":${i},"judul":"Ünïcode ${i}"}`]).flat();
      await Promise.all([akun.tulis("a", 1, "v", 7, ...catatan), kode.tulis("v", 1, "f:1", "lama"), utuh.tulis("f:1", "lama")]);
      await kode.batasi(5000);

      const tua = join(folder, `sinkron-${hari(-31)}T00-00-00-000Z.json`);
      const muda = join(folder, `sinkron-${hari(-29)}T00-00-00-000Z.json`);
      const lain = join(folder, "catatanku.json");
      for (const berkas of [tua, muda, lain]) writeFileSync(berkas, "{}");
      assert.equal((await alat("cadangan", `--ke=${folder}`)).kode, 0);
      assert.deepEqual([tua, muda, lain].map(existsSync), [false, true, true]);
      const berkas = join(folder, readdirSync(folder).sort().at(-1));

      // Grup dari uji lain ikut tersalin. Hanya milik uji ini yang boleh dikembalikan.
      const isi = JSON.parse(readFileSync(berkas, "utf8"));
      isi.grup = Object.fromEntries([akun, kode, utuh].map(({ nama }) => [nama, isi.grup[nama]]));
      writeFileSync(berkas, JSON.stringify(isi));

      await Promise.all([akun.hapus(), kode.hapus(), utuh.tulis("f:1", "baru")]);
      assert.match((await alat("pulihkan", berkas)).teks, /3 daftar, 2 di antaranya tidak ada[\s\S]*Belum ada yang diubah/);
      assert.equal(await akun.baca("a"), null, "berubah padahal belum diminta");

      assert.match((await alat("pulihkan", berkas, "--jalankan")).teks, /2 daftar dikembalikan/);
      const kembali = await redis(["HGETALL", akun.nama]);
      assert.deepEqual([...kembali].sort(), ["a", "1", "v", "7", ...catatan].sort());
      assert.equal(await akun.umur(), -1, "akun tidak boleh kedaluwarsa");
      assert.ok((await kode.umur()) > 4900 && (await kode.umur()) <= 5000);
      assert.equal(await utuh.baca("f:1"), "baru", "daftar yang masih ada ditimpa");
      assert.match((await alat("pulihkan", berkas, "--jalankan")).teks, /0 di antaranya/);
    } finally {
      await Promise.all([akun, kode, utuh].map((g) => g.hapus()));
    }
  });

  test("berkas yang salah ditolak", async () => {
    const berkas = join(folder, "palsu.json");
    writeFileSync(berkas, JSON.stringify({ versi: 1, grup: { "bareng:abc": { habis: null, isi: ["a", "b"] } } }));
    const hasil = await Promise.all([alat("pulihkan", berkas, "--jalankan"), alat("pulihkan"), alat("ngawur")]);
    assert.deepEqual(hasil.map((h) => h.kode), [1, 1, 1]);
  });
});

describe("catatan galat", { skip: tanpaRedis }, () => {
  const tanda = `uji${randomUUID().slice(0, 8)}`;
  const kunci = `galat:lokal:${hari(0)}`;
  const lapor = (message, page = "/id/film/1", opsi = {}) => kirim("/api/errors", { message, page }, { "x-forwarded-for": ip(), ...opsi });
  after(async () => {
    const milikku = (await redis(["HKEYS", kunci])).filter((f) => f.includes(tanda));
    if (milikku.length > 0) await redis(["HDEL", kunci, ...milikku]);
  });

  test("galat browser dihitung tanpa data pengguna", async () => {
    const pesan = `${tanda} "judul rahasia" a@b.id 10.1.2.3 https://x.id/a?kunci=1 ${"k".repeat(43)}`;
    await Promise.all([lapor(pesan), lapor(pesan), lapor(`${tanda} ruang`, "/id/together/abcdefgh?x=1"), lapor(`${tanda} aneh`, "/id/<script>")]);
    const { teks } = await alat("galat", "--lokal");
    assert.ok(teks.includes(`2x  Browser film: ${tanda} "…" … … https://x.id/a …`), teks);
    assert.ok(teks.includes(`Browser together: ${tanda} ruang`) && teks.includes(`Browser lain: ${tanda} aneh`));
    assert.ok(!/rahasia|abcdefgh|script/.test(teks.split("\n").filter((b) => b.includes(tanda)).join()));
    const umur = await redis(["TTL", kunci]);
    assert.ok(umur > 13 * 86_400 && umur <= 14 * 86_400);
  });

  test("galat server yang sudah ditangani ikut tercatat", async () => {
    const jumlah = async () => Number((await redis(["HGET", kunci, "Nonton bareng: Redis 500 database mati"])) ?? 0);
    const awal = await jumlah();
    assert.equal((await teman().lihat(RUANG_RUSAK)).status, 503);
    for (let i = 0; i < 40 && (await jumlah()) <= awal; i++) await new Promise((lanjut) => setTimeout(lanjut, 50));
    assert.ok((await jumlah()) > awal);
  });

  test("laporan ngawur ditolak, dan satu alamat IP dibatasi", async () => {
    const status = await Promise.all([lapor(""), lapor(5), lapor("x", 5), kirim("/api/errors", "x"), lapor("x", "/id", { "content-type": "text/plain" })]);
    assert.deepEqual(status.map((s) => s.status), [400, 400, 400, 400, 400]);
    const alamat = ip();
    for (let i = 0; i < 24; i += 8) await Promise.all(Array.from({ length: 8 }, () => lapor(`${tanda} banjir`, "/id", { "x-forwarded-for": alamat })));
    // Batas per menit di server bisa memotong lebih awal, tetapi tidak pernah lebih dari 20.
    assert.ok(Number(await redis(["HGET", kunci, `Browser beranda: ${tanda} banjir`])) <= 20);
  });
});
