// Rahbar yuklagan mahsulot rasmlarini bazadan beradi: /r/<id>
export async function onRequestGet({ env, params }) {
  const id = String(params.id || "");
  if (!/^[a-f0-9]{16}$/.test(id) || !env.DB) return new Response("Topilmadi", { status: 404 });
  let r = null;
  try { r = await env.DB.prepare("SELECT tur, data FROM rasm WHERE id=?").bind(id).first(); } catch (e) { }
  if (!r) return new Response("Topilmadi", { status: 404 });
  return new Response(new Uint8Array(r.data), { headers: { "Content-Type": r.tur, "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" } });
}
