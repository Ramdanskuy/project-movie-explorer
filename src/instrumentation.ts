import type { Instrumentation } from "next";

/** Galat yang tidak ditangani di server. Next.js sudah menulisnya ke log, jadi di sini cukup dihitung. */
export const onRequestError: Instrumentation.onRequestError = async (error, _, { routePath }) => {
  const { record } = await import("@/lib/errors");
  await record(`Server ${routePath}`, error);
};
