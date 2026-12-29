import "server-only";
import { createHash, createHmac, randomBytes } from "node:crypto";
import { databaseReady } from "./redis";
import { LOGIN_PATH } from "./sync-items";

/**
 * Masuk dengan Google. Yang diminta hanya nomor akunnya (`sub`), tanpa nama dan email, dan nomor itu tidak disimpan:
 * bersama ACCOUNT_KEY ia diolah menjadi kunci grup sinkron. Mengganti ACCOUNT_KEY memutus semua akun dari datanya.
 */
const config = () => ({ id: process.env.GOOGLE_CLIENT_ID, secret: process.env.GOOGLE_CLIENT_SECRET, key: process.env.ACCOUNT_KEY });
/** Tanpa ketiga nilai ini tombol masuk tidak ditampilkan. */
export const accountReady = () => {
  const { id, secret, key } = config();
  return databaseReady() && Boolean(id && secret && key && key.length >= 32);
};

export const LOGIN_COOKIE = "masuk";
export const LOGIN_SECONDS = 600;

const random = () => randomBytes(32).toString("base64url");
const callback = (origin: string) => `${origin}${LOGIN_PATH}/selesai`;

/** `state` mencegah orang lain memasukkan pengguna ke akun mereka; `verifier` membuktikan yang menukar kode adalah yang memintanya. */
export function startLogin(origin: string) {
  const [state, verifier] = [random(), random()];
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: config().id!, redirect_uri: callback(origin), response_type: "code", scope: "openid", state,
    code_challenge: createHash("sha256").update(verifier).digest("base64url"), code_challenge_method: "S256",
    // Selalu bertanya akun yang mana, supaya aman di laptop yang dipakai bersama.
    prompt: "select_account",
  }).toString();
  return { url: url.href, state, verifier };
}

/** Menukar kode dari Google dengan kunci grup milik akun itu. Melempar galat bila jawabannya tidak bisa dipercaya. */
export async function finishLogin(origin: string, code: string, verifier: string) {
  const { id, secret, key } = config();
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    body: new URLSearchParams({ code, client_id: id!, client_secret: secret!, redirect_uri: callback(origin), grant_type: "authorization_code", code_verifier: verifier }),
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`Google ${res.status}`);
  const { id_token } = (await res.json()) as { id_token?: unknown };
  // Tanda tangannya tidak perlu diperiksa, karena token ini diterima langsung dari Google lewat HTTPS.
  const { iss, aud, exp, sub } = JSON.parse(Buffer.from(String(id_token).split(".")[1] ?? "", "base64url").toString()) as Record<string, unknown>;
  const valid = (iss === "https://accounts.google.com" || iss === "accounts.google.com") && aud === id && Number(exp) * 1000 > Date.now();
  if (!valid || typeof sub !== "string" || !sub) throw new Error("ID token Google tidak sah");
  return createHmac("sha256", key!).update(`akun:${sub}`).digest("base64url");
}
