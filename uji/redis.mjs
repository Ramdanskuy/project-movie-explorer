import net from "node:net";
import tls from "node:tls";

/** Membaca satu jawaban Redis (RESP2). Mengembalikan [nilai, posisi berikutnya], atau null bila datanya belum lengkap. */
function baca(data, mulai = 0) {
  const akhir = data.indexOf("\r\n", mulai);
  if (akhir < 0) return null;
  const jenis = String.fromCharCode(data[mulai]);
  const isi = data.toString("utf8", mulai + 1, akhir);
  let posisi = akhir + 2;
  if (jenis === "+") return [isi, posisi];
  if (jenis === "-") return [new Error(isi), posisi];
  if (jenis === ":") return [Number(isi), posisi];
  const panjang = Number(isi);
  if (panjang < 0) return [null, posisi];
  if (jenis === "$") return data.length < posisi + panjang + 2 ? null : [data.toString("utf8", posisi, posisi + panjang), posisi + panjang + 2];
  const daftar = [];
  for (let i = 0; i < panjang; i++) {
    const satu = baca(data, posisi);
    if (!satu) return null;
    daftar.push(satu[0]);
    posisi = satu[1];
  }
  return [daftar, posisi];
}

const tulis = (perintah) => `*${perintah.length}\r\n${perintah.map((x) => `$${Buffer.byteLength(String(x))}\r\n${x}\r\n`).join("")}`;

/** Menjalankan satu perintah di Redis pada REDIS_URL. Galat dari Redis dikembalikan, bukan dilempar. */
export function redis(perintah) {
  const { protocol, hostname, port, username, password } = new URL(process.env.REDIS_URL);
  return new Promise((selesai, gagal) => {
    const kabel = (protocol === "rediss:" ? tls : net).connect({ host: hostname, port: Number(port || 6379), servername: hostname });
    const antre = password ? [["AUTH", username || "default", decodeURIComponent(password)], perintah] : [perintah];
    let data = Buffer.alloc(0);
    kabel.on("error", gagal);
    kabel.on("data", (potongan) => {
      data = Buffer.concat([data, potongan]);
      for (let satu = baca(data); satu; satu = baca(data)) {
        data = data.subarray(satu[1]);
        antre.shift();
        if (antre.length > 0 && !(satu[0] instanceof Error)) continue;
        kabel.end();
        return selesai(satu[0]);
      }
    });
    kabel.write(antre.map(tulis).join(""));
  });
}
