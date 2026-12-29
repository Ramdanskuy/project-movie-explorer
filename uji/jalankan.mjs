/** Membangun aplikasi dengan layanan tiruan, menyalakannya di port kosong, lalu menjalankan semua uji. */
import { spawn } from "node:child_process";
import { mkdtempSync, openSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RAHASIA } from "./data.mjs";

const folder = mkdtempSync(join(tmpdir(), "uji-movie-explorer-"));
const logAi = join(folder, "ai.log");
const logServer = join(folder, "server.log");
writeFileSync(logAi, "");

const port = await new Promise((selesai) => {
  const s = createServer().listen(0, () => {
    const { port } = s.address();
    s.close(() => selesai(port));
  });
});
// Nilai kosong tetap ditulis, supaya Next.js tidak mengambil database asli dari .env.local.
const adaRedis = Boolean(process.env.REDIS_URL);
const env = {
  ...process.env,
  TMDB_TOKEN: RAHASIA.tmdb, GEMINI_API_KEY: RAHASIA.gemini, ASK_CODE: RAHASIA.kode,
  KV_REST_API_URL: adaRedis ? "http://redis.uji" : "", KV_REST_API_TOKEN: adaRedis ? RAHASIA.redis : "",
  GOOGLE_CLIENT_ID: RAHASIA.googleId, GOOGLE_CLIENT_SECRET: RAHASIA.googleRahasia, ACCOUNT_KEY: RAHASIA.kunciAkun,
  NEXT_TELEMETRY_DISABLED: "1", UJI_LOG_AI: logAi, UJI_URL: `http://localhost:${port}`,
};
const denganTiruan = { ...env, NODE_OPTIONS: `--import=${new URL("./tiruan.mjs", import.meta.url)}` };
const next = join("node_modules", "next", "dist", "bin", "next");
const jalan = (argumen, opsi) => new Promise((selesai) => spawn(process.execPath, argumen, { stdio: "inherit", ...opsi }).on("exit", (kode) => selesai(kode ?? 1)));

let kode = await jalan([next, "build"], { env: denganTiruan });
if (kode === 0) {
  const log = openSync(logServer, "w");
  const server = spawn(process.execPath, [next, "start", "-p", String(port)], { env: denganTiruan, stdio: ["ignore", log, log] });
  try {
    const batas = Date.now() + 30_000;
    while (!(await fetch(env.UJI_URL, { redirect: "manual" }).catch(() => null))) {
      if (Date.now() > batas || server.exitCode !== null) throw new Error("Server uji tidak menyala.");
      await new Promise((lanjut) => setTimeout(lanjut, 200));
    }
    kode = await jalan(["--test", "uji/*.test.mjs"], { env });
  } catch (error) {
    console.error(error.message);
    kode = 1;
  } finally {
    server.kill();
  }
  if (kode !== 0) console.log(`\nCatatan server:\n${readFileSync(logServer, "utf8").slice(-6000)}`);
}
if (!adaRedis) console.log("\nUji nonton bareng dan sinkron dilewati karena REDIS_URL kosong. Di GitHub keduanya tetap dijalankan.");
if (!process.env.CI) console.log("Folder .next sekarang berisi data karangan. Jalankan `npm run build` sebelum `npm start`.");
try { rmSync(folder, { recursive: true, force: true }); } catch { /* Windows kadang masih memegang berkas log. */ }
process.exit(kode);
