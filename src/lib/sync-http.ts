import "server-only";

const MAX_BODY = 512 * 1024;

export const json = (body: object) => Response.json(body, { headers: { "Cache-Control": "no-store" } });
export const bad = (status: number) => new Response(null, { status });
export function failed(error: unknown) {
  console.error("Sinkron:", error instanceof Error ? error.message : error);
  return bad(503);
}

/** Hanya menerima JSON: formulir dari situs lain tidak bisa mengirim jenis isi ini. */
export async function readJson(request: Request): Promise<Record<string, unknown> | null> {
  if (!request.headers.get("content-type")?.startsWith("application/json")) return null;
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  try {
    const body: unknown = JSON.parse(text);
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
