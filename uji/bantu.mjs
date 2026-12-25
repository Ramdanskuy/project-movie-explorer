import { randomInt } from "node:crypto";

export const URL_UJI = process.env.UJI_URL;
export const tanpaRedis = process.env.REDIS_URL ? false : "REDIS_URL kosong";
/** Alamat IP karangan, supaya batas percobaan tiap uji tidak saling memengaruhi. */
export const ip = () => Array.from({ length: 4 }, () => randomInt(1, 255)).join(".");

export async function buka(alamat, { cookie = "", ...headers } = {}) {
  for (let ulang = 0; ; ulang++) {
    const res = await fetch(URL_UJI + alamat, { redirect: "manual", headers: { cookie, ...headers } });
    const html = await res.text();
    // Kunjungan pertama bisa dikirim terpotong-potong dan disusun di browser; kunjungan berikutnya sudah utuh.
    if (!html.includes('$RS("') || ulang === 3) return { status: res.status, headers: res.headers, html };
  }
}

export async function kirim(alamat, isi, { method = "POST", ...headers } = {}) {
  const res = await fetch(URL_UJI + alamat, { method, headers: { "content-type": "application/json", ...headers }, body: isi === undefined || typeof isi === "string" ? isi : JSON.stringify(isi) });
  return { status: res.status, headers: res.headers, isi: await res.json().catch(() => null) };
}

/** Pilihan di halaman Malam ini, Serial, atau asisten, dibaca dari data yang dikirim ke browser. */
export function pilihan({ html }) {
  const data = html.replace(/\\"/g, '"').replace(/\\\\/g, "\\").match(/"picks":(\[\{"id".*?\}\]),"lang"/s);
  return data ? JSON.parse(data[1]) : [];
}
export const idPilihan = (halaman) => pilihan(halaman).map((p) => p.id);

const bersih = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<!--.*?-->/g, "");
export const bagian = ({ html }) => [...bersih(html).matchAll(/<h2 id="([\w-]+)"/g)].map((m) => m[1]);
export function isiBagian({ html }, nama) {
  const teks = bersih(html);
  const awal = teks.indexOf(`aria-labelledby="${nama}"`);
  return awal < 0 ? "" : teks.slice(awal, teks.indexOf("</section>", awal));
}
/** ID kartu yang tampil, sesuai urutannya. */
export const kartu = (teks, jenis = "film") => [...bersih(teks).matchAll(new RegExp(`href="/(?:id|en)/${jenis}/(\\d+)"`, "g"))].map((m) => Number(m[1]));
