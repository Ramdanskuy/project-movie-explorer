import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { rmSync } from "node:fs";
import { after, before, describe, test } from "node:test";
import { buatRuang, grupAkun, ip, tanpaRedis, teman } from "./bantu.mjs";
import { JUDUL_PANJANG, hari, RAHASIA, SUTRADARA } from "./data.mjs";
import { GAMBAR, nyalakan, tanpaChrome } from "./peramban.mjs";

/** HP kecil sampai layar lebar, termasuk tepat sebelum dan sesudah tata letaknya berganti. */
const LEBAR = [320, 350, 360, 361, 375, 412, 639, 640, 767, 768, 1023, 1024, 1100, 1279, 1280, 1536];
const film = (id, isi) => ({ id, title: `Film Uji ${id}`, year: "2010", poster: `/film${id}.jpg`, runtime: 148, at: id, ...isi });
const serial = (id, isi) => ({ id, title: `Serial Uji ${id}`, year: "2010", poster: `/serial${id}.jpg`, season: 1, episode: 2, ahead: [45, 46, 47], at: id, ...isi });
const DAFTAR = "movie-explorer:watchlist";
const SIMPANAN = {
  [DAFTAR]: JSON.stringify([
    film(1, { seen: false }), film(904, { title: JUDUL_PANJANG, seen: false }), film(2, { seen: true, taste: "suka", watched: hari(-3), again: true }),
    film(3, { seen: true, taste: "biasa", watched: hari(-40) }), film(905, { title: JUDUL_PANJANG, seen: true, watched: hari(-2) }),
  ]),
  "movie-explorer:series": JSON.stringify([serial(501, { title: "Serial Tayang", season: 2, news: "baru" }), serial(502, { title: JUDUL_PANJANG, episode: 1 }), serial(3, { done: true, taste: "suka" })]),
};
const COOKIE = { akses: createHash("sha256").update(RAHASIA.kode).digest("hex") };

/** Dijalankan di dalam halaman. Mengembalikan daftar bagian yang patah. */
function periksa() {
  const lebar = document.documentElement.clientWidth;
  const sebut = (x) => `<${x.localName}> "${(x.innerText || x.ariaLabel || x.placeholder || "").trim().slice(0, 40)}"`;
  const tampak = (x) => x.checkVisibility() && !x.closest(".sr-only, [aria-hidden=true], svg");
  const bisaDigeser = (x) => { for (; x; x = x.parentElement) if (["auto", "scroll"].includes(getComputedStyle(x).overflowX)) return true; return false; };
  const kotakTeks = (simpul) => { const r = document.createRange(); r.selectNodeContents(simpul); return [...r.getClientRects()].filter((k) => k.width > 0); };
  const tulisan = (x) => { const jalan = document.createTreeWalker(x, NodeFilter.SHOW_TEXT), isi = []; while (jalan.nextNode()) if (jalan.currentNode.data.trim() && tampak(jalan.currentNode.parentElement)) isi.push(jalan.currentNode); return isi; };
  const patah = new Set();

  if (document.documentElement.scrollWidth > lebar) patah.add(`halaman bisa digeser ke samping sampai ${document.documentElement.scrollWidth}px`);

  for (const simpul of tulisan(document.body)) {
    const x = simpul.parentElement;
    // Tulisan yang memang dipotong dengan titik-titik tidak dihitung.
    if (bisaDigeser(x) || x.closest(".truncate, [class*=line-clamp]")) continue;
    if (kotakTeks(simpul).some((k) => k.left < -1 || k.right > lebar + 1)) patah.add(`tulisan keluar dari layar: ${sebut(x)}`);
  }
  for (const x of document.querySelectorAll("button, a")) if (tampak(x) && getComputedStyle(x).display !== "inline" && x.scrollWidth > x.clientWidth + 1 && !x.querySelector(".sr-only")) patah.add(`isi tombol meluber: ${sebut(x)}`);

  const kepala = [...document.querySelectorAll("header a, header button, header input")].filter(tampak);
  for (const x of kepala) {
    const k = x.getBoundingClientRect();
    if (k.right > lebar + 1) patah.add(`header keluar dari layar: ${sebut(x)}`);
    if (new Set(tulisan(x).flatMap(kotakTeks).map((b) => Math.round(b.top))).size > 1) patah.add(`header patah menjadi dua baris: ${sebut(x)}`);
    for (const y of kepala) {
      if (x === y || x.contains(y) || y.contains(x)) continue;
      const l = y.getBoundingClientRect();
      if (Math.min(k.right, l.right) - Math.max(k.left, l.left) > 1 && Math.min(k.bottom, l.bottom) - Math.max(k.top, l.top) > 1) patah.add(`header bertumpuk: ${[sebut(x), sebut(y)].sort().join(" dan ")}`);
    }
  }
  return [...patah];
}

describe("tampilan di browser", { skip: tanpaChrome, concurrency: 4, timeout: 180_000 }, () => {
  let chrome;
  before(async () => {
    rmSync(GAMBAR, { recursive: true, force: true });
    chrome = await nyalakan();
  });
  after(() => chrome?.matikan());

  /** Membuka satu halaman dalam dua bahasa dan semua lebar. Bila ada yang patah, potretnya disimpan. */
  async function rapi(alamat, isi) {
    const tab = await chrome.tab({ cookie: COOKIE, simpanan: SIMPANAN });
    try {
      const patah = [];
      for (const bahasa of ["id", "en"]) {
        await tab.lebar(LEBAR[0]);
        await tab.buka(`/${bahasa}${alamat}`);
        await tab.sampai(`"${isi}" tampil di /${bahasa}${alamat}`, (isi) => document.querySelector(isi)?.checkVisibility(), isi);
        for (const lebar of LEBAR) {
          await tab.lebar(lebar);
          const hasil = await tab.jalankan(periksa);
          if (hasil.length === 0) continue;
          await tab.potret(`${bahasa}${alamat.replace(/\W+/g, "-")}-${lebar}`);
          patah.push(...hasil.map((h) => `/${bahasa}${alamat} pada ${lebar}px: ${h}`));
        }
      }
      assert.deepEqual(patah, []);
      assert.deepEqual(tab.galat, [], "ada galat di browser");
    } finally {
      await tab.tutup();
    }
  }

  // Penandanya memastikan yang diperiksa memang halaman itu, bukan halaman galat.
  for (const [nama, alamat, isi] of [
    ["malam ini", "", "#judul"],
    ["asisten", "/ask?q=film+keluarga+tampilan", "main form"],
    ["jelajah", "/explore", "main a[href*='/film/']"],
    ["hasil pencarian", "/explore?q=super", "main a[href*='/film/904']"],
    ["film", "/film/1", "main h1"],
    ["film berjudul panjang", "/film/904", "main h1"],
    ["serial malam ini", "/series", "main a[href*='/series/']"],
    ["detail serial", "/series/501", "main h1"],
    ["orang", `/person/${SUTRADARA}`, "main h1"],
    ["watchlist", "/watchlist", "main a[href*='/film/904']"],
    ["catatan tontonan", "/watchlist/log", "main a[href*='/film/905']"],
    ["kebijakan privasi", "/privacy", "main dl"],
    ["ketentuan layanan", "/terms", "main h2"],
    ["halaman yang tidak ada", "/ngawur", "main a"],
  ]) test(`${nama} rapi di semua lebar layar`, () => rapi(alamat, isi));

  test("ruang nonton bareng rapi di semua lebar layar", { skip: tanpaRedis }, async () => {
    const [film, serial] = await Promise.all([buatRuang(), buatRuang(ip(), "/id/series")]);
    await rapi(`/together/${film.kode}`, "main button[aria-pressed]");
    await rapi(`/together/${serial.kode}`, "main button[aria-pressed]");
  });

  /** Uji tombol: satu tab, dan browser tidak boleh mencatat galat. */
  const coba = (nama, { skip, ...opsi }, jalan) => test(nama, { skip }, async () => {
    const tab = await chrome.tab(opsi);
    try {
      await tab.lebar(375);
      await jalan(tab);
      assert.deepEqual(tab.galat, [], "ada galat di browser");
    } catch (error) {
      await tab.potret(nama.replace(/\W+/g, "-")).catch(() => {});
      throw error;
    } finally {
      await tab.tutup();
    }
  });

  coba("trailer berhenti saat halamannya ditinggalkan", {}, async (tab) => {
    for (const alamat of ["/id/film/1", "/id/series/501"]) {
      await tab.buka(alamat);
      await tab.tekan("Putar trailer");
      await tab.sampai("pemutarnya tampil", () => document.querySelector("iframe")?.checkVisibility());
      await tab.tekan("Watchlist");
      await tab.sampai("halaman watchlist", () => location.pathname === "/id/watchlist" && document.querySelector("main h1")?.checkVisibility());
      // React membuangnya sesaat setelah halaman baru tampil, lebih lama bila perangkatnya sibuk.
      await tab.sampai(`pemutar dari ${alamat} dibuang`, () => !document.querySelector("iframe"));
      await tab.jalankan(() => history.back());
      await tab.sampai("tombol trailer kembali", () => [...document.querySelectorAll("button")].some((b) => b.checkVisibility() && b.textContent.includes("Putar trailer")));
      assert.equal(await tab.jalankan(() => document.querySelectorAll("iframe").length), 0);
    }
  });

  coba("menyimpan film yang sudah ditonton tidak menghapus nilai dan tanggalnya", { simpanan: { [DAFTAR]: JSON.stringify([film(1, { seen: true, taste: "suka", watched: hari(-9) })]) } }, async (tab) => {
    const catatan = () => tab.jalankan((kunci) => { const [{ seen, taste, watched, again = false }] = JSON.parse(localStorage.getItem(kunci)); return { seen, taste, watched, again }; }, DAFTAR);
    const lama = { seen: true, taste: "suka", watched: hari(-9) };
    await tab.buka("/id/film/1");
    await tab.tekan("Simpan");
    await tab.sampai("tombolnya berubah", () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Tersimpan"));
    assert.deepEqual(await catatan(), { ...lama, again: true });
    await tab.tekan("Tersimpan");
    await tab.sampai("tombolnya kembali", () => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Simpan"));
    assert.deepEqual(await catatan(), { ...lama, again: false });
  });

  coba("ruang yang sepi dibaca makin jarang, lalu cepat lagi saat disentuh", { skip: tanpaRedis }, async (tab) => {
    const { kode, ids } = await buatRuang();
    await tab.buka("/id");
    // Jam browser dimajukan, dan jeda yang dipasang halaman dicatat, supaya ujinya tidak perlu menunggu bermenit-menit.
    await tab.jalankan((kode) => {
      const [jam, pasang] = [Date.now, window.setTimeout];
      window.maju = 0;
      window.jeda = [];
      Date.now = () => jam() + window.maju;
      window.setTimeout = (isi, ms, ...lain) => { if (ms >= 4000) window.jeda.push(ms); return pasang(isi, ms >= 4000 ? 300 : ms, ...lain); };
      window.next.router.push(`/id/together/${kode}`);
    }, kode);
    // Jawaban pertama selalu dihitung sebagai perubahan, jadi jamnya baru dimajukan setelah itu.
    await tab.sampai("jeda pendek", () => window.jeda.length > 1 && window.jeda.at(-1) === 4000);
    await tab.jalankan(() => { window.maju = 2 * 60_000; });
    await tab.sampai("jeda sedang", () => window.jeda.at(-1) === 10_000);
    await tab.jalankan(() => { window.maju = 10 * 60_000; });
    await tab.sampai("jeda panjang", () => window.jeda.at(-1) === 30_000);
    await tab.jalankan(() => document.querySelector("h1").dispatchEvent(new PointerEvent("pointerdown", { bubbles: true })));
    await tab.sampai("cepat lagi setelah disentuh", () => window.jeda.at(-1) === 4000);
    await tab.jalankan(() => { window.maju = 20 * 60_000; });
    await tab.sampai("jeda panjang lagi", () => window.jeda.at(-1) === 30_000);
    await teman().pilih(kode, [ids[0]]);
    await tab.sampai("suara baru tampil dan jedanya pendek", () => document.body.innerText.includes("1 orang") && window.jeda.at(-1) === 4000);
    await tab.jalankan(() => window.next.router.push("/id/watchlist"));
    await tab.sampai("halaman watchlist", () => location.pathname === "/id/watchlist");
    const jumlah = () => tab.jalankan(() => window.jeda.length);
    await new Promise((lanjut) => setTimeout(lanjut, 500));
    const awal = await jumlah();
    await new Promise((lanjut) => setTimeout(lanjut, 900));
    assert.equal(await jumlah(), awal, "masih membaca setelah ruangnya ditinggalkan");
  });

  test("galat di browser dilaporkan sekali, dan galat ekstensi diabaikan", async () => {
    const tab = await chrome.tab({});
    try {
      await tab.buka("/id");
      const kiriman = await tab.jalankan(async () => {
        const asli = window.fetch;
        const kiriman = [];
        window.fetch = (alamat, opsi) => (alamat === "/api/errors" ? (kiriman.push(JSON.parse(opsi.body)), Promise.resolve(new Response(null, { status: 204 }))) : asli(alamat, opsi));
        const lempar = (pesan, filename) => window.dispatchEvent(new ErrorEvent("error", { error: new Error(pesan), filename }));
        lempar("rusak", `${location.origin}/a.js`);
        lempar("rusak", `${location.origin}/a.js`);
        lempar("ekstensi", "chrome-extension://abc/a.js");
        return kiriman;
      });
      assert.deepEqual(kiriman, [{ message: "Error: rusak", page: "/id" }]);
    } finally {
      await tab.tutup();
    }
  });

  /** Menekan tombol masuk dan menunggu kembali dari Google, sampai panelnya menampilkan `teks`. */
  async function masuk(tab, teks) {
    await tab.buka("/id/watchlist");
    await tab.sampai("tombol Google ditekan", () => { const a = document.querySelector('a[href^="/api/sync/google"]'); a?.click(); return Boolean(a); });
    await tab.sampai(`"${teks}" tampil`, (teks) => document.querySelector("section[aria-labelledby=sinkron]")?.innerText.includes(teks) && !location.search, teks);
  }
  async function keluar(tab) {
    await tab.tekan("Keluar");
    await tab.sampai("pesan lama hilang saat ditanya", () => document.body.innerText.includes("mau diapakan?") && !document.body.innerText.includes("Sudah masuk."));
    await tab.tekan("Keluar, simpan di sini");
    await tab.sampai("pesan sudah keluar", () => document.body.innerText.includes("Sudah keluar. Daftarnya tetap ada di perangkat ini."));
  }
  const judul = (tab) => tab.jalankan((kunci) => JSON.parse(localStorage.getItem(kunci) ?? "[]").map((f) => f.id).sort(), DAFTAR);
  const isi = (...id) => ({ [DAFTAR]: JSON.stringify(id.map((n) => film(n, { seen: false }))) });

  coba("masuk dengan Google, keluar, dan daftarnya kembali lagi", { skip: tanpaRedis, simpanan: isi(1) }, async (tab) => {
    const akun = `uji-${randomUUID()}`;
    try {
      await masuk(tab, "Batal masuk. Daftarmu tidak berubah.");
      assert.deepEqual(await judul(tab), [1]);
      tab.google.akun = akun;
      await masuk(tab, "digabung dengan daftar akunmu");
      assert.ok(await grupAkun(akun).baca("f:1"), "daftar di perangkat belum sampai ke akun");
      await tab.tekan("Keluar");
      await tab.tekan("Keluar, hapus dari sini");
      await tab.sampai("daftarnya kosong", (kunci) => localStorage.getItem(kunci) === "[]" && !localStorage.getItem("movie-explorer:sync"), DAFTAR);
      await masuk(tab, "digabung dengan daftar akunmu");
      assert.deepEqual(await judul(tab), [1]);
      await keluar(tab);
      assert.deepEqual(await judul(tab), [1]);
    } finally {
      await grupAkun(akun).hapus();
    }
  });

  coba("daftar milik akun lain tidak ikut masuk tanpa ditanya", { skip: tanpaRedis, simpanan: isi(1) }, async (tab) => {
    const [pertama, kedua] = [`uji-${randomUUID()}`, `uji-${randomUUID()}`];
    try {
      tab.google.akun = pertama;
      await masuk(tab, "digabung dengan daftar akunmu");
      await keluar(tab);
      tab.google.akun = kedua;
      await masuk(tab, "berasal dari akun lain");
      assert.equal(await grupAkun(kedua).baca("f:1"), null, "daftar terkirim sebelum pengguna memilih");
      await tab.lebar(320);
      assert.deepEqual(await tab.jalankan(periksa), []);
      await tab.tekan("Batal masuk");
      await tab.sampai("pesan batal", () => document.body.innerText.includes("Batal masuk. Daftarmu tidak berubah."));
      assert.deepEqual(await judul(tab), [1]);
      await masuk(tab, "berasal dari akun lain");
      await tab.tekan("Ganti dengan daftar akun ini");
      await tab.sampai("daftarnya diganti", (kunci) => localStorage.getItem(kunci) === "[]", DAFTAR);
      assert.equal(await grupAkun(kedua).baca("f:1"), null);
      assert.ok(await grupAkun(pertama).baca("f:1"), "daftar akun pertama ikut hilang");
    } finally {
      await Promise.all([pertama, kedua].map((sub) => grupAkun(sub).hapus()));
    }
  });

  coba("perangkat lain dikeluarkan, lalu akunnya dihapus", { skip: tanpaRedis, simpanan: isi(1) }, async (tab) => {
    const akun = `uji-${randomUUID()}`;
    const kedua = await chrome.tab({ akun });
    try {
      tab.google.akun = akun;
      await masuk(kedua, "digabung dengan daftar akunmu");
      await masuk(tab, "di 2 perangkat");
      await tab.tekan("Keluarkan perangkat lain");
      await tab.sampai("pertanyaannya", () => document.body.innerText.includes("Hanya perangkat ini yang tetap masuk"));
      assert.deepEqual(await tab.jalankan(periksa), []);
      await tab.tekan("Keluarkan perangkat lain");
      await tab.sampai("tinggal satu perangkat", () => document.body.innerText.includes("Perangkat lain sudah dikeluarkan.") && document.body.innerText.includes("di 1 perangkat"));
      // Aplikasi tidak menyamakan ulang dalam 3 detik, jadi waktunya dimundurkan seolah baru dibuka lagi nanti.
      await kedua.jalankan((kunci) => localStorage.setItem(kunci, JSON.stringify({ ...JSON.parse(localStorage.getItem(kunci)), last: 0 })), "movie-explorer:sync");
      await kedua.buka("/id/watchlist");
      await kedua.sampai("perangkat kedua keluar", () => !localStorage.getItem("movie-explorer:sync"));

      await tab.tekan("Hapus akun");
      await tab.tekan("Tidak jadi");
      assert.ok(await grupAkun(akun).baca("f:1"), "akun terhapus padahal batal");
      await tab.tekan("Hapus akun");
      await tab.sampai("pertanyaannya", () => document.body.innerText.includes("Ini tidak bisa dibatalkan"));
      assert.deepEqual(await tab.jalankan(periksa), []);
      await tab.tekan("Hapus akun");
      await tab.sampai("akun terhapus", () => document.body.innerText.includes("Akunmu sudah dihapus."));
      assert.equal(await grupAkun(akun).umur(), -2);
      assert.deepEqual(await judul(tab), [1]);
    } finally {
      await Promise.all([grupAkun(akun).hapus(), kedua.tutup()]);
    }
  });

  coba("tema mengikuti perangkat, bisa diganti, dan diingat", { gelap: true }, async (tab) => {
    const tema = () => tab.jalankan(() => [document.documentElement.dataset.theme, getComputedStyle(document.body).backgroundColor]);
    await tab.buka("/id");
    assert.deepEqual(await tema(), ["dark", "rgb(16, 20, 43)"]);
    await tab.tekan("Ganti tema terang atau gelap");
    assert.deepEqual(await tema(), ["light", "rgb(238, 242, 251)"]);
    await tab.buka("/id/watchlist");
    assert.deepEqual(await tema(), ["light", "rgb(238, 242, 251)"]);
  });
});
