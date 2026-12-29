import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { after, describe, test } from "node:test";
import { grupAkun, kembaliDariGoogle, perangkat, putuskanSemua, tanpaRedis, URL_UJI } from "./bantu.mjs";
import { RAHASIA } from "./data.mjs";
import { redis } from "./redis.mjs";

const akunUji = [];
const akunBaru = () => { const sub = `uji-${randomUUID()}`; akunUji.push(sub); return sub; };
const film = (id, at = Date.now()) => ({ id, at, data: { id, title: `Film ${id}`, year: "2020", poster: null, runtime: 100, seen: false } });
const idFilm = (jawaban) => jawaban.isi.f.map((x) => x.id).sort();

async function mulai() {
  const res = await fetch(`${URL_UJI}/api/sync/google?lang=en`, { redirect: "manual" });
  const setelan = res.headers.getSetCookie().join("; ");
  return { res, setelan, tujuan: res.headers.get("location"), cookie: /masuk=[^;]+/.exec(setelan)?.[0] };
}
async function selesai(alat, alamat, cookie = "") {
  const res = await fetch(alamat, { redirect: "manual", headers: { cookie: [alat.cookie, cookie].filter(Boolean).join("; "), "x-forwarded-for": alat.ip } });
  alat.terima(res.headers);
  return res.headers.get("location")?.replace(URL_UJI, "");
}
async function masuk(alat, sub, isi) {
  const { tujuan, cookie } = await mulai();
  return selesai(alat, kembaliDariGoogle(tujuan, sub, isi), cookie);
}
/** Seperti browser: setelah kembali dari Google, penanda grupnya dibaca dulu. */
async function perangkatAkun(sub) {
  const alat = perangkat();
  assert.equal(await masuk(alat, sub), "/en/watchlist?masuk=ok");
  assert.equal((await alat.grup()).isi.account, true);
  return alat;
}

describe("masuk dengan Google", { skip: tanpaRedis, concurrency: true }, () => {
  after(async () => {
    // Langsung ke database, jadi tetap bersih walaupun servernya bermasalah.
    await Promise.all(akunUji.map((sub) => grupAkun(sub).hapus()));
    await putuskanSemua();
  });

  test("permintaan ke Google hanya meminta nomor akun", async () => {
    const { res, tujuan, setelan } = await mulai();
    assert.equal(res.status, 303);
    const url = new URL(tujuan);
    assert.equal(url.origin + url.pathname, "https://accounts.google.com/o/oauth2/v2/auth");
    const { state, code_challenge, ...lain } = Object.fromEntries(url.searchParams);
    assert.ok(state.length >= 40 && code_challenge.length === 43);
    assert.deepEqual(lain, { client_id: RAHASIA.googleId, redirect_uri: `${URL_UJI}/api/sync/google/selesai`, response_type: "code", scope: "openid", code_challenge_method: "S256", prompt: "select_account" });
    for (const aturan of [/httponly/i, /secure/i, /samesite=lax/i, /path=\/api\/sync\/google/i, /max-age=600/i]) assert.match(setelan, aturan);
  });

  test("akun yang sama membuka daftar yang sama, dan tetap ada setelah keluar", async () => {
    const [satu, dua] = [akunBaru(), akunBaru()];
    const [a, b, lain] = await Promise.all([perangkatAkun(satu), perangkatAkun(satu), perangkatAkun(dua)]);
    assert.equal(a.tanda, b.tanda);
    assert.ok(!a.cookie.includes(a.tanda) && !a.cookie.includes(satu));
    await a.sinkron(0, [film(1)]);
    await lain.sinkron(0, [film(2)]);
    assert.deepEqual([idFilm(await b.sinkron()), idFilm(await lain.sinkron())], [[1], [2]]);
    assert.equal(await grupAkun(satu).umur(), -1);
    await a.putus();
    await b.putus();
    assert.deepEqual(idFilm(await (await perangkatAkun(satu)).sinkron()), [1]);
  });

  test("jawaban yang tidak sah ditolak", async () => {
    const sub = akunBaru();
    const palsu = {
      "PKCE tidak cocok": { tantangan: "x" }, "untuk aplikasi lain": { aud: "aplikasi-lain" }, "bukan dari Google": { iss: "https://jahat.example" },
      kedaluwarsa: { exp: 1000 }, "tanpa nomor akun": { sub: "" }, "nomor akun bukan teks": { sub: 7 },
    };
    await Promise.all(Object.entries(palsu).map(async ([nama, isi]) => {
      const alat = perangkat();
      assert.equal(await masuk(alat, sub, isi), "/en/watchlist?masuk=gagal", nama);
      assert.equal(alat.cookie, "", nama);
    }));
    const [{ tujuan, cookie }, lain] = [await mulai(), await mulai()];
    const alamat = kembaliDariGoogle(tujuan, sub);
    const alat = perangkat();
    // Tautan milik orang lain, atau dibuka di browser yang tidak memulai proses masuknya.
    assert.equal(await selesai(alat, alamat, lain.cookie), "/en/watchlist?masuk=gagal");
    assert.equal(await selesai(alat, alamat), "/id/watchlist?masuk=gagal");
    const batal = `${URL_UJI}/api/sync/google/selesai?${new URLSearchParams({ state: new URL(tujuan).searchParams.get("state"), error: "access_denied" })}`;
    assert.equal(await selesai(alat, batal, cookie), "/en/watchlist?masuk=batal");
    assert.equal(alat.cookie, "");
    assert.equal(await grupAkun(sub).baca("a"), null);
  });

  test("perangkat lain dikeluarkan, dan kode sambungnya ikut mati", async () => {
    const sub = akunBaru();
    const [a, hilang, baru] = [await perangkatAkun(sub), await perangkatAkun(sub), perangkat()];
    await a.sinkron(0, [film(1)]);
    const kodeLama = (await hilang.buatKode()).isi.code;
    assert.equal((await a.atur("others")).status, 200);
    assert.equal((await hilang.sinkron(0, [film(2)])).status, 404);
    assert.equal((await baru.sambung(kodeLama)).status, 404);
    const { isi } = await a.sinkron();
    assert.deepEqual([isi.devices, isi.f.map((x) => x.id)], [1, [1]]);
    // Kode yang dibuat sesudahnya tetap berfungsi, juga setelah perangkat dikeluarkan lebih dari sekali.
    await a.atur("others");
    assert.equal((await baru.sambung((await a.buatKode()).isi.code)).status, 200);
    assert.equal((await a.sinkron()).isi.devices, 2);
  });

  test("hapus akun mengosongkan database, dan hanya bisa dari perangkat yang masuk", async () => {
    const [sub, lain] = [akunBaru(), akunBaru()];
    const [a, b, orang, biasa] = [await perangkatAkun(sub), await perangkatAkun(sub), await perangkatAkun(lain), perangkat()];
    await a.sinkron(0, [film(1)]);
    await biasa.buatKode();
    // Grup kode sambung, perangkat yang tidak terdaftar, tab lama, dan perintah ngawur.
    assert.equal((await biasa.atur("delete")).status, 404);
    assert.equal((await perangkat().atur("delete")).status, 404);
    assert.equal((await a.atur("ngawur")).status, 400);
    const tanda = a.tanda;
    for (const salah of [orang.tanda, undefined]) {
      a.tanda = salah;
      assert.equal((await a.atur("delete")).status, 409);
    }
    a.tanda = tanda;
    assert.ok(await grupAkun(sub).baca("f:1"));

    assert.equal((await a.atur("delete")).status, 200);
    assert.equal(a.cookie, "");
    assert.equal(await grupAkun(sub).umur(), -2, "data akun masih ada");
    assert.equal((await b.sinkron(0, [film(3)])).status, 404);
    assert.equal(await grupAkun(sub).umur(), -2, "perangkat lain menghidupkan lagi akunnya");
    assert.equal((await orang.sinkron()).status, 200);
    assert.deepEqual(idFilm(await (await perangkatAkun(sub)).sinkron()), []);
  });

  test("terlalu banyak percobaan dari satu alamat ditolak dengan alasannya", async () => {
    const [sub, alat] = [akunBaru(), perangkat()];
    await redis(["SET", `sinkron-batas:masuk:${createHash("sha256").update(alat.ip).digest("hex").slice(0, 24)}`, 99, "EX", 60]);
    assert.equal(await masuk(alat, sub), "/en/watchlist?masuk=ok");
    assert.equal(await masuk(perangkat(alat.ip), sub), "/en/watchlist?masuk=batas");
  });

  test("tab lama tidak bisa mengirim daftarnya ke akun yang baru masuk", async () => {
    const sub = akunBaru();
    const [a, teman] = [perangkat(), perangkat()];
    await teman.sambung((await a.buatKode()).isi.code);
    await a.sinkron(0, [film(1)]);
    const lama = a.tanda;
    assert.equal(await masuk(a, sub), "/en/watchlist?masuk=ok");
    for (const tanda of [lama, undefined, "ngawur"]) {
      a.tanda = tanda;
      assert.equal((await a.sinkron(0, [film(9)])).status, 409);
    }
    assert.equal(await grupAkun(sub).baca("f:9"), null);
    // Kode sambung dari tab lama juga tidak boleh membuka akun itu.
    a.tanda = lama;
    const { code } = (await a.buatKode()).isi;
    const baru = perangkat();
    await baru.sambung(code);
    assert.equal((await baru.grup()).isi.account, false);
    // Perangkat lain di grup kode sambung tidak terganggu, termasuk yang belum mengirim penanda.
    teman.tanda = undefined;
    const { status, isi } = await teman.sinkron();
    assert.deepEqual([status, isi.devices, isi.f.map((x) => x.id)], [200, 1, [1]]);
  });
});
