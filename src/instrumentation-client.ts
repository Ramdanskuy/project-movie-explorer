import { sendError } from "@/lib/send-error";

// Galat dari ekstensi browser bukan milik aplikasi ini, jadi hanya kode dari alamat sendiri yang dilaporkan.
window.addEventListener("error", ({ error, message, filename }) => {
  if (filename?.startsWith(location.origin)) sendError(error ?? message);
});
window.addEventListener("unhandledrejection", ({ reason }) => {
  if (reason instanceof Error && reason.stack?.includes(location.origin)) sendError(reason);
});
