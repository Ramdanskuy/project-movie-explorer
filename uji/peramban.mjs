/** Mengendalikan Chrome lewat DevTools Protocol, tanpa paket tambahan: Node.js sudah punya WebSocket. */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { kembaliDariGoogle, URL_UJI } from "./bantu.mjs";

const CHROME = [
  process.env.CHROME_PATH,
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
].find((alamat) => alamat && existsSync(alamat));
// Di GitHub ujinya tidak boleh terlewat diam-diam.
export const tanpaChrome = CHROME || process.env.CI ? false : "Chrome tidak ditemukan";

export const GAMBAR = join("uji", "gambar");
const POSTER = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="780" height="1170"><rect width="780" height="1170" fill="#789"/></svg>').toString("base64");
const jeda = (ms) => new Promise((lanjut) => setTimeout(lanjut, ms));

export async function nyalakan() {
  if (!CHROME) throw new Error("Chrome tidak ditemukan. Isi CHROME_PATH dengan alamat berkasnya.");
  const folder = mkdtempSync(join(tmpdir(), "uji-chrome-"));
  const proses = spawn(CHROME, [
    "--headless=new", "--remote-debugging-port=0", `--user-data-dir=${folder}`, "--no-first-run", "--disable-extensions", "--disable-background-networking",
    // Hanya server uji yang bisa dihubungi, jadi hasilnya tidak bergantung pada internet.
    "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE localhost", "about:blank",
  ], { stdio: ["ignore", "ignore", "pipe"] });
  const alamat = await new Promise((selesai, gagal) => {
    let catatan = "";
    const batas = setTimeout(() => gagal(new Error(`Chrome tidak menyala:\n${catatan}`)), 30_000);
    proses.on("error", gagal);
    proses.stderr.on("data", (teks) => {
      catatan += teks;
      const cocok = catatan.match(/DevTools listening on (ws:\S+)/);
      if (cocok) { clearTimeout(batas); selesai(cocok[1]); }
    });
  });
  const kabel = new WebSocket(alamat);
  await new Promise((selesai, gagal) => { kabel.onopen = selesai; kabel.onerror = gagal; });
  const tunggu = new Map();
  const pendengar = new Map();
  let nomor = 0;
  kabel.onmessage = ({ data }) => {
    const { id, result, error, method, params, sessionId } = JSON.parse(data);
    if (!id) return pendengar.get(sessionId)?.(method, params);
    const { selesai, gagal } = tunggu.get(id);
    tunggu.delete(id);
    if (error) gagal(new Error(error.message));
    else selesai(result);
  };
  // Chrome yang mati mendadak tidak boleh membuat uji menunggu selamanya.
  kabel.onclose = () => { for (const { gagal } of tunggu.values()) gagal(new Error("Chrome berhenti mendadak.")); };
  const perintah = (method, params = {}, sessionId) => new Promise((selesai, gagal) => {
    tunggu.set(++nomor, { selesai, gagal });
    kabel.send(JSON.stringify({ id: nomor, method, params, sessionId }));
  });

  return {
    /** Tab dengan cookie dan penyimpanan sendiri. `akun` adalah akun yang dipilih di halaman Google; tanpa itu pengguna membatalkan. */
    async tab({ cookie = {}, simpanan = {}, gelap = false, akun } = {}) {
      const google = { akun };
      const { browserContextId } = await perintah("Target.createBrowserContext");
      const { targetId } = await perintah("Target.createTarget", { url: "about:blank", browserContextId });
      const { sessionId } = await perintah("Target.attachToTarget", { targetId, flatten: true });
      const kirim = (method, params) => perintah(method, params, sessionId);
      const galat = [];
      pendengar.set(sessionId, (method, params) => {
        if (method === "Runtime.exceptionThrown") galat.push(params.exceptionDetails.exception?.description ?? params.exceptionDetails.text);
        if (method === "Runtime.consoleAPICalled" && params.type === "error") galat.push(params.args.map((a) => a.value ?? a.description).join(" "));
        if (method === "Fetch.requestPaused" && params.request.url.startsWith("https://accounts.google.com/")) {
          const minta = new URL(params.request.url).searchParams;
          const value = google.akun ? kembaliDariGoogle(params.request.url, google.akun) : `${minta.get("redirect_uri")}?${new URLSearchParams({ state: minta.get("state"), error: "access_denied" })}`;
          kirim("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: 302, responseHeaders: [{ name: "location", value }] }).catch(() => {});
        } else if (method === "Fetch.requestPaused") {
          const jenis = params.request.url.includes("image.tmdb.org") ? "image/svg+xml" : "text/html";
          kirim("Fetch.fulfillRequest", { requestId: params.requestId, responseCode: 200, responseHeaders: [{ name: "content-type", value: jenis }], body: jenis === "text/html" ? "" : POSTER }).catch(() => {});
        }
      });
      await Promise.all([
        kirim("Page.enable"), kirim("Runtime.enable"),
        kirim("Fetch.enable", { patterns: ["https://image.tmdb.org/*", "https://www.youtube-nocookie.com/*", "https://accounts.google.com/*"].map((urlPattern) => ({ urlPattern })) }),
        // Tanpa animasi, supaya ukurannya tidak diambil di tengah gerakan.
        kirim("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }, { name: "prefers-color-scheme", value: gelap ? "dark" : "light" }] }),
        ...Object.entries(cookie).map(([name, value]) => kirim("Network.setCookie", { name, value, url: URL_UJI })),
        kirim("Page.addScriptToEvaluateOnNewDocument", { source: `for (const [k, v] of Object.entries(${JSON.stringify(simpanan)})) if (localStorage.getItem(k) === null) localStorage.setItem(k, v);` }),
      ]);

      const jalankan = async (isi, ...argumen) => {
        const { result, exceptionDetails } = await kirim("Runtime.evaluate", { expression: `(${isi})(...${JSON.stringify(argumen)})`, awaitPromise: true, returnByValue: true });
        if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
        return result.value;
      };
      /** Mengulang pertanyaan sampai jawabannya "ya". Halaman yang sedang berganti dianggap belum siap. */
      const sampai = async (ket, isi, ...argumen) => {
        for (const batas = Date.now() + 10_000; Date.now() < batas; await jeda(50)) {
          const hasil = await jalankan(isi, ...argumen).catch(() => null);
          if (hasil) return hasil;
        }
        throw new Error(`Terlalu lama menunggu ${ket}`);
      };
      return {
        galat, jalankan, sampai, google,
        async lebar(width, height = 800) {
          await kirim("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: false });
          // Bilah gulir memakan lebar layar di laptop, tetapi tidak di HP dan tablet.
          await kirim("Emulation.setScrollbarsHidden", { hidden: width < 1024 });
        },
        async buka(alamat) {
          const { errorText } = await kirim("Page.navigate", { url: URL_UJI + alamat });
          if (errorText) throw new Error(`${alamat}: ${errorText}`);
          await sampai(`${alamat} selesai dimuat`, async () => {
            await document.fonts.ready;
            // React sudah mengambil alih halaman, jadi tombolnya bisa ditekan dan isi localStorage sudah tampil.
            return location.href !== "about:blank" && document.readyState === "complete" && !document.querySelector(".wait") &&
              Object.keys(document.querySelector("header button") ?? {}).some((k) => k.startsWith("__react"));
          });
        },
        /** Menekan tombol atau tautan yang sedang terlihat, dicari dari tulisannya. */
        tekan: (teks) => sampai(`"${teks}" bisa ditekan`, (teks) => {
          const sasaran = [...document.querySelectorAll("button, a")].find((x) => x.checkVisibility() && (x.textContent.trim() === teks || x.ariaLabel === teks) && Object.keys(x).some((k) => k.startsWith("__react")));
          sasaran?.click();
          return Boolean(sasaran);
        }, teks),
        async potret(nama) {
          const { data } = await kirim("Page.captureScreenshot", { format: "png", captureBeyondViewport: true });
          mkdirSync(GAMBAR, { recursive: true });
          writeFileSync(join(GAMBAR, `${nama}.png`), data, "base64");
        },
        tutup: () => perintah("Target.disposeBrowserContext", { browserContextId }),
      };
    },
    async matikan() {
      const berhenti = new Promise((selesai) => proses.on("exit", selesai));
      await perintah("Browser.close").catch(() => proses.kill());
      await berhenti;
      try { rmSync(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* Windows kadang masih memegang berkasnya. */ }
    },
  };
}
