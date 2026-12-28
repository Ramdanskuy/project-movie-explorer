import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { after, describe, test } from "node:test";
import { ip, kirim, tanpaRedis } from "./bantu.mjs";
import { redis } from "./redis.mjs";

const semua = [];
/** Satu HP atau laptop dengan cookie sendiri. */
function perangkat(alamatIp = ip()) {
  let cookie = "";
  let setelan = "";
  const minta = async (alamat, isi, opsi = {}) => {
    const jawaban = await kirim(alamat, isi, { cookie, "x-forwarded-for": alamatIp, ...opsi });
    setelan = jawaban.headers.getSetCookie().join("; ");
    const nilai = /sinkron=([^;]*)/.exec(setelan);
    if (nilai) cookie = nilai[1] && `sinkron=${nilai[1]}`;
    return jawaban;
  };
  const alat = {
    minta, buatKode: () => minta("/api/sync/pair", {}), sambung: (code) => minta("/api/sync/join", { code }),
    sinkron: (v = 0, f = [], s = []) => minta("/api/sync", { v, f, s }), putus: () => minta("/api/sync", undefined, { method: "DELETE" }),
    get cookie() { return cookie; }, set cookie(isi) { cookie = isi; }, get setelan() { return setelan; },
  };
  semua.push(alat);
  return alat;
}
async function sepasang() {
  const [a, b] = [perangkat(), perangkat()];
  await b.sambung((await a.buatKode()).isi.code);
  return [a, b];
}

/** Melihat dan mengubah isi grup langsung di database. */
function grup({ cookie }) {
  const [kunci, id] = cookie.slice("sinkron=".length).split(".");
  const nama = `sinkron:${createHash("sha256").update(kunci).digest("hex")}`;
  return { perangkat: `d:${id}`, tulis: (...isi) => redis(["HSET", nama, ...isi]), baca: (isi) => redis(["HGET", nama, isi]), umur: () => redis(["TTL", nama]), batasi: (detik) => redis(["EXPIRE", nama, detik]), hapus: () => redis(["DEL", nama]) };
}
const detik = () => Math.floor(Date.now() / 1000);
/** Bersama dua perangkat dari `sepasang`, grupnya menjadi penuh. */
const pengisi = () => Array.from({ length: 8 }, (_, i) => [`d:${String(i).repeat(12)}`, detik() - 100 - i]).flat();

const kini = Date.now();
const film = (id, isi = {}) => ({ id, title: `Film ${id}`, year: "2020", poster: "/a.jpg", runtime: 100, seen: false, ...isi });
const serial = (id, season, episode, isi = {}) => ({ id, title: `Serial ${id}`, year: "2020", poster: null, season, episode, ahead: [50, null], ...isi });
const catat = (data, at) => ({ id: data.id, at, data });
const cari = (daftar, id) => daftar.find((x) => x.id === id);

describe("sinkron", { skip: tanpaRedis }, () => {
  after(() => Promise.all(semua.filter((p) => p.cookie).map((p) => p.putus())));

  test("kode sambung hanya sekali pakai dan kuncinya tersembunyi", async () => {
    const [a, b, c] = [perangkat(), perangkat(), perangkat()];
    assert.equal((await a.sinkron()).status, 404);
    const { isi } = await a.buatKode();
    assert.match(isi.code, /^[a-z2-9]{8}$/);
    for (const aturan of [/httponly/i, /secure/i, /samesite=lax/i, /path=\/api\/sync/i]) assert.match(a.setelan, aturan);
    assert.ok(!JSON.stringify(isi).includes(a.cookie.slice(8, 30)));
    assert.equal((await b.sambung("aaaabbbb")).status, 404);
    assert.equal((await b.sambung(`${isi.code.slice(0, 4).toUpperCase()} ${isi.code.slice(4)}`)).status, 200);
    assert.equal((await c.sambung(isi.code)).status, 404);
  });

  test("perubahan terbaru menang di kedua perangkat", async () => {
    const [a, b] = await sepasang();
    let v = (await a.sinkron(0, [catat(film(1), kini - 9000), catat(film(2, { seen: true }), 0)], [catat(serial(1, 1, 3), kini - 9000)])).isi.v;
    const dariB = (await b.sinkron(0, [catat(film(1, { seen: true }), kini - 5000), catat(film(2), 0), catat(film(3), kini - 4000)], [catat(serial(1, 1, 1), kini - 20_000)])).isi;
    assert.equal(dariB.devices, 2);
    assert.deepEqual(dariB.f.map((x) => [x.id, x.data.seen]), [[2, true]]);
    assert.equal(cari(dariB.s, 1).data.episode, 3);
    const dariA = (await a.sinkron(v)).isi;
    assert.deepEqual(dariA.f.map((x) => x.id).sort(), [1, 3]);
    v = dariA.v;
    assert.deepEqual((await a.sinkron(v)).isi.f, []);
    // Yang dihapus tidak hidup lagi karena catatan lama.
    await a.sinkron(v, [{ id: 3, at: kini - 1000, data: null }]);
    await b.sinkron(dariB.v, [catat(film(3), kini - 3000)]);
    assert.equal(cari((await a.sinkron()).isi.f, 3).data, null);
  });

  test("kiriman bersamaan tidak ada yang hilang", async () => {
    const [a, b] = await sepasang();
    await Promise.all(Array.from({ length: 12 }, (_, i) => (i % 2 ? a : b).sinkron(0, [catat(film(100 + i), kini + i)])));
    assert.equal((await a.sinkron()).isi.f.length, 12);
    await a.sinkron(0, Array.from({ length: 300 }, (_, i) => catat(film(1000 + i), kini)));
    assert.equal((await b.sinkron()).isi.f.length, 312);
  });

  test("isi ngawur dan jam yang salah disaring", async () => {
    const [a, b] = await sepasang();
    await a.sinkron(0, [
      catat(film(200), kini + 9e8), catat({ ...film(201), poster: "https://jahat.example/x.js", title: "x".repeat(5000), rahasia: 1, runtime: "<b>" }, kini),
      { id: -1, at: 1, data: {} }, { id: "202", at: 1, data: film(202) }, null, { id: 203, at: "x", data: film(203) },
    ], [{ id: 204, at: kini, data: { season: "a" } }, catat(serial(205, 1, 2, { news: "baru" }), kini), catat(serial(206, 1, 2, { news: "<b>" }), kini)]);
    const { f, s } = (await b.sinkron()).isi;
    assert.ok(cari(f, 200).at < Date.now() + 1000);
    const { poster, title, rahasia, runtime } = cari(f, 201).data;
    assert.deepEqual([poster, title.length, rahasia, runtime], [null, 300, undefined, null]);
    assert.deepEqual(f.map((x) => x.id).sort(), [200, 201]);
    assert.deepEqual(s.map((x) => x.id).sort(), [205, 206]);
    assert.deepEqual([cari(s, 205).data.news, cari(s, 206).data.news], ["baru", undefined]);
    assert.equal((await a.minta("/api/sync", "{")).status, 400);
    assert.equal((await a.minta("/api/sync", { v: 0, f: ["x".repeat(600_000)] })).status, 400);
    assert.equal((await a.minta("/api/sync/join", JSON.stringify({ code: "aaaabbbb" }), { "content-type": "text/plain" })).status, 400);
  });

  test("penilaian ikut tersinkron, yang ngawur dibuang", async () => {
    const [a, b] = await sepasang();
    await a.sinkron(0, [catat(film(1, { seen: true, taste: "suka" }), kini), catat(film(2, { seen: true, taste: "<b>" }), kini), catat(film(3, { taste: "suka" }), kini)]);
    const { f } = (await b.sinkron()).isi;
    assert.deepEqual([1, 2, 3].map((id) => cari(f, id).data.taste), ["suka", undefined, undefined]);
    await a.sinkron(0, [], [catat(serial(1, 1, 3, { taste: "kurang" }), kini), catat(serial(2, 1, 3, { taste: 7 }), kini), catat(serial(3, 1, 1, { hidden: true, taste: "suka" }), kini)]);
    const { s } = (await b.sinkron()).isi;
    assert.deepEqual([1, 2, 3].map((id) => cari(s, id).data.taste), ["kurang", undefined, undefined]);
  });

  test("film yang mau ditonton lagi membawa nilai dan tanggalnya", async () => {
    const [a, b] = await sepasang();
    const lagi = { seen: true, taste: "suka", watched: "2026-12-20", again: true };
    await a.sinkron(0, [catat(film(1, lagi), kini), catat(film(2, { again: true }), kini), catat(film(3, { ...lagi, again: 1 }), kini)]);
    const { f } = (await b.sinkron()).isi;
    assert.deepEqual([1, 2, 3].map((id) => { const { seen, taste, watched, again } = cari(f, id).data; return [seen, taste, watched, again]; }),
      [[true, "suka", "2026-12-20", true], [false, undefined, undefined, undefined], [true, "suka", "2026-12-20", undefined]]);
  });

  test("catatan tontonan ikut tersinkron, yang ngawur dibuang", async () => {
    const [a, b] = await sepasang();
    await a.sinkron(0, [
      catat(film(1, { seen: true, watched: "2026-12-26" }), kini), catat(film(2, { seen: true, watched: "2026-02-31" }), kini), catat(film(3, { watched: "2026-12-26" }), kini),
    ], [
      catat(serial(1, 1, 3, { log: [["2026-11", 2, 90], ["2026-12", 5, 230]] }), kini),
      catat(serial(2, 1, 3, { log: [["2026-13", 1, 1], ["2026-12", -1, 5], ["2026-12", 1, "x"], "x", null, ["2026-10", 1, 0]] }), kini), catat(serial(3, 1, 3, { log: "x" }), kini),
    ]);
    const { f, s } = (await b.sinkron()).isi;
    assert.deepEqual([1, 2, 3].map((id) => cari(f, id).data.watched), ["2026-12-26", undefined, undefined]);
    assert.deepEqual([1, 2, 3].map((id) => cari(s, id).data.log), [[["2026-11", 2, 90], ["2026-12", 5, 230]], [["2026-10", 1, 0]], undefined]);
  });

  test("grup terpisah, dan data terhapus setelah semua perangkat putus", async () => {
    const [[a, b], lain] = [await sepasang(), perangkat()];
    await a.sinkron(0, [catat(film(1), kini)]);
    await lain.buatKode();
    assert.deepEqual((await lain.sinkron()).isi.f, []);
    await b.putus();
    assert.equal((await a.sinkron()).isi.devices, 1);
    const lama = a.cookie;
    await a.putus();
    a.cookie = lama;
    assert.equal((await a.sinkron()).status, 404);
    const palsu = perangkat();
    palsu.cookie = `sinkron=${"A".repeat(43)}.0123456789ab`;
    assert.equal((await palsu.sinkron()).status, 404);
  });

  test("grup akun tidak kedaluwarsa dan tetap ada setelah semua perangkat keluar", async () => {
    const [[a, b], [c]] = await Promise.all([sepasang(), sepasang()]);
    const [akun, biasa] = [grup(a), grup(c)];
    try {
      await akun.tulis("a", 1);
      // Masa berlaku pendek, supaya terlihat siapa yang diperpanjang dan sisa uji terhapus sendiri.
      await Promise.all([akun.batasi(3000), biasa.batasi(3000)]);
      await Promise.all([a.sinkron(0, [catat(film(1), kini)]), c.sinkron(0, [catat(film(1), kini)])]);
      assert.ok(await akun.umur() <= 3000, "grup akun diberi masa berlaku");
      assert.ok(await biasa.umur() > 86_400 * 179);
      const { isi } = await b.sinkron();
      assert.deepEqual([isi.devices, isi.f.map((x) => x.id), isi.s], [2, [1], []]);
      await a.putus();
      await b.putus();
      assert.ok(await akun.baca("f:1"), "data akun ikut terhapus");
    } finally {
      await akun.hapus();
    }
  });

  test("perangkat ke-11 menggantikan yang terlama di grup akun, dan ditolak di grup lain", async () => {
    const [[a, b], [c], baru, ditolak] = [...await Promise.all([sepasang(), sepasang()]), perangkat(), perangkat()];
    const [akun, biasa] = [grup(a), grup(c)];
    try {
      // Angka 1 adalah isi dari versi aplikasi sebelumnya.
      await Promise.all([akun.tulis("a", 1, ...pengisi(), akun.perangkat, 1), biasa.tulis(...pengisi()), akun.batasi(3000)]);
      const [kodeAkun, kodeBiasa] = (await Promise.all([b.buatKode(), c.buatKode()])).map((x) => x.isi.code);
      assert.deepEqual([(await baru.sambung(kodeAkun)).status, (await ditolak.sambung(kodeBiasa)).status], [200, 409]);
      assert.equal((await baru.sinkron()).isi.devices, 10);
      assert.deepEqual([(await a.sinkron()).status, (await b.sinkron()).status], [404, 200]);
    } finally {
      await Promise.all([akun.hapus(), biasa.hapus()]);
    }
  });

  test("waktu terakhir perangkat dipakai dicatat paling banyak sekali sehari", async () => {
    const [a] = await sepasang();
    const { perangkat, tulis, baca } = grup(a);
    const tadi = detik() - 3600;
    await tulis(perangkat, tadi);
    await a.sinkron();
    assert.equal(Number(await baca(perangkat)), tadi);
    await tulis(perangkat, tadi - 86_400);
    await a.sinkron();
    assert.ok(Number(await baca(perangkat)) >= detik() - 60);
  });

  test("tebakan kode dibatasi 10 kali", async () => {
    const penebak = perangkat();
    const status = [];
    for (let i = 0; i < 11; i++) status.push((await penebak.sambung("zzzzzzz2")).status);
    assert.deepEqual(status, [...Array(10).fill(404), 429]);
  });
});
