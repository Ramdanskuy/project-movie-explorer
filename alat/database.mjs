/**
 * Alat pemilik untuk database, dijalankan dari laptop atau server sendiri:
 *   npm run cadangan                      menyalin semua daftar yang tersinkron ke folder `cadangan`
 *   npm run pulihkan -- <berkas>          menampilkan daftar yang hilang dari database, tanpa mengubah apa pun
 *   npm run pulihkan -- <berkas> --jalankan   mengembalikannya; daftar yang masih ada tidak disentuh
 *   npm run galat                         menampilkan galat 14 hari terakhir di situs publik (`-- --lokal` untuk selain itu)
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";

const HARI = 86_400_000;
/** Sama dengan yang dijanjikan di halaman privasi (src/lib/legal.ts). */
const SIMPAN_HARI = 30;
const BERKAS = /^sinkron-(\d{4}-\d{2}-\d{2})T[\d-]+Z\.json$/;
const GRUP = /^sinkron:[0-9a-f]{64}$/;

const { KV_REST_API_URL: alamat, KV_REST_API_TOKEN: token } = process.env;

async function redis(...perintah) {
  const res = await fetch(alamat, { method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify(perintah), signal: AbortSignal.timeout(20_000) });
  const isi = await res.json().catch(() => null);
  if (!res.ok || !isi || isi.error) throw new Error(`Database menjawab ${res.status} ${isi?.error ?? ""}`.trim());
  return isi.result;
}

async function cariKunci(pola) {
  const semua = new Set();
  let posisi = "0";
  do {
    const [lanjut, kunci] = await redis("SCAN", posisi, "MATCH", pola, "COUNT", 1000);
    posisi = String(lanjut);
    for (const k of kunci) semua.add(k);
  } while (posisi !== "0");
  return [...semua];
}

/** Sepuluh sekaligus, supaya cepat tanpa membanjiri database. */
async function setiap(daftar, kerjakan) {
  const hasil = [];
  for (let i = 0; i < daftar.length; i += 10) hasil.push(...(await Promise.all(daftar.slice(i, i + 10).map(kerjakan))));
  return hasil;
}

async function cadangkan(folder) {
  const kunci = (await cariKunci("sinkron:*")).filter((k) => GRUP.test(k));
  const grup = {};
  await setiap(kunci, async (k) => {
    const [isi, sisa] = await Promise.all([redis("HGETALL", k), redis("PTTL", k)]);
    if (isi.length > 0) grup[k] = { habis: sisa > 0 ? Date.now() + sisa : null, isi };
  });
  const jumlah = Object.keys(grup).length;
  // Bisa jadi databasenya baru saja terhapus. Cadangan lama justru sedang dibutuhkan.
  if (jumlah === 0) throw new Error("Tidak ada daftar di database, jadi tidak ada yang dicadangkan. Cadangan lama tidak dihapus.");

  mkdirSync(folder, { recursive: true });
  const nama = join(folder, `sinkron-${new Date().toISOString().replace(/[:.]/g, "-")}.json`);
  // Ditulis ke nama sementara dulu, supaya berkas yang terpotong tidak dikira cadangan yang utuh.
  writeFileSync(`${nama}.sementara`, JSON.stringify({ versi: 1, dibuat: new Date().toISOString(), grup }));
  renameSync(`${nama}.sementara`, nama);
  const usang = readdirSync(folder).filter((f) => Date.parse(BERKAS.exec(f)?.[1]) < Date.now() - SIMPAN_HARI * HARI);
  for (const f of usang) rmSync(join(folder, f));
  console.log(`${jumlah} daftar disimpan di ${nama}`);
  if (usang.length > 0) console.log(`${usang.length} cadangan yang lebih tua dari ${SIMPAN_HARI} hari dihapus.`);
}

async function pulihkan(berkas, jalankan) {
  if (!berkas || !existsSync(berkas)) throw new Error("Sebutkan berkas cadangannya, misalnya: npm run pulihkan -- cadangan/sinkron-....json");
  const { versi, dibuat, grup } = JSON.parse(readFileSync(berkas, "utf8"));
  if (versi !== 1 || !grup || !Object.keys(grup).every((k) => GRUP.test(k))) throw new Error("Isi berkas ini bukan cadangan Movie Explorer.");
  const berlaku = Object.entries(grup).filter(([, { habis }]) => habis === null || habis > Date.now());
  const hilang = (await setiap(berlaku, async (satu) => ((await redis("EXISTS", satu[0])) ? null : satu))).filter(Boolean);
  console.log(`Cadangan ${dibuat}: ${Object.keys(grup).length} daftar, ${hilang.length} di antaranya tidak ada di database.`);
  if (hilang.length === 0) return;
  if (!jalankan) return console.log("Belum ada yang diubah. Daftar yang hilang bisa berarti akunnya sengaja dihapus pemiliknya. Tambahkan --jalankan untuk mengembalikan semuanya.");

  const hasil = await setiap(hilang, async ([kunci, { habis, isi }]) => {
    // Disusun di kunci sementara, lalu diganti namanya sekaligus. Daftar yang sempat dibuat lagi oleh pemiliknya tidak ditimpa.
    const sementara = `pulih:${kunci}`;
    await redis("DEL", sementara);
    for (let i = 0; i < isi.length; i += 500) await redis("HSET", sementara, ...isi.slice(i, i + 500));
    if (habis !== null) await redis("PEXPIREAT", sementara, Math.round(habis));
    const jadi = Number(await redis("RENAMENX", sementara, kunci));
    if (!jadi) await redis("DEL", sementara);
    return jadi;
  });
  console.log(`${hasil.filter(Boolean).length} daftar dikembalikan.`);
}

async function tampilkanGalat(tempat) {
  const kunci = (await cariKunci(`galat:${tempat}:*`)).sort().reverse();
  if (kunci.length === 0) return console.log("Tidak ada galat dalam 14 hari terakhir.");
  for (const k of kunci) {
    const isi = await redis("HGETALL", k);
    const baris = Array.from({ length: isi.length / 2 }, (_, i) => [isi[2 * i], Number(isi[2 * i + 1])]).sort((a, b) => b[1] - a[1]);
    console.log(`\n${k.split(":")[2]} (UTC)`);
    for (const [pesan, jumlah] of baris) console.log(`${String(jumlah).padStart(6)}x  ${pesan}`);
  }
}

try {
  const { values, positionals: [perintah, berkas] } = parseArgs({ allowPositionals: true, options: { jalankan: { type: "boolean" }, lokal: { type: "boolean" }, ke: { type: "string", default: "cadangan" } } });
  if (!alamat || !token) throw new Error("KV_REST_API_URL dan KV_REST_API_TOKEN belum diisi. Lihat .env.example.");
  if (perintah === "cadangan") await cadangkan(values.ke);
  else if (perintah === "pulihkan") await pulihkan(berkas, values.jalankan);
  else if (perintah === "galat") await tampilkanGalat(values.lokal ? "lokal" : "publik");
  else throw new Error("Perintahnya: cadangan, pulihkan, atau galat.");
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
