// Naturelle: Cloudflare Worker. /api va /r/<id> serverda ishlaydi, qolgani public/ papkasidan beriladi.
import { onRequest as api } from "./api.js";

async function rasm(env, id) {
  if (!/^[a-f0-9]{16}$/.test(id) || !env.DB) return new Response("Topilmadi", { status: 404 });
  let r = null;
  try { r = await env.DB.prepare("SELECT tur, data FROM rasm WHERE id=?").bind(id).first(); } catch (e) { }
  if (!r) return new Response("Topilmadi", { status: 404 });
  return new Response(new Uint8Array(r.data), { headers: { "Content-Type": r.tur, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if (url.pathname === "/api") return api({ request, env, ctx });
    const m = url.pathname.match(/^\/r\/([^/]+)$/);
    if (m && request.method === "GET") return rasm(env, m[1]);
    return env.ASSETS.fetch(request);
  },
};
