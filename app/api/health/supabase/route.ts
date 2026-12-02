import { connection } from "next/server";

import { createClient } from "@/lib/supabase/server";

const headers = { "Cache-Control": "no-store" };

/**
 * GET /api/health/supabase — comprueba la conexión real con Postgres vía rpc('health').
 * 200 { ok: true } si responde 'ok'; 503 { ok: false } en cualquier otro caso
 * (el detalle solo va a console.error, nunca a la respuesta).
 */
export async function GET(): Promise<Response> {
  // Con cacheComponents, un GET sin APIs de petición se prerenderiza en build.
  // connection() lo obliga a ejecutarse en cada petición, incluso si createClient
  // falla antes de llegar a cookies() (p. ej. por falta de variables de entorno).
  await connection();

  try {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("health");

    if (error) {
      console.error("[health/supabase] Error en rpc('health') (red o Postgres):", error);
      return Response.json({ ok: false }, { status: 503, headers });
    }
    if (data !== "ok") {
      console.error("[health/supabase] Respuesta inesperada de health():", data);
      return Response.json({ ok: false }, { status: 503, headers });
    }

    return Response.json({ ok: true }, { status: 200, headers });
  } catch (err) {
    console.error("[health/supabase] Error de configuración o de red:", err);
    return Response.json({ ok: false }, { status: 503, headers });
  }
}
