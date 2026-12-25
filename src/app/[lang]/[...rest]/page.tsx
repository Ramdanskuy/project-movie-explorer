import { notFound } from "next/navigation";

/** Alamat yang tidak dikenal tetap memakai halaman 404 dalam bahasa yang dipilih. */
export default function Page() {
  notFound();
}
