// Naturelle sayti uchun server qismi (Cloudflare Pages Functions).
// Ma'lumotlar Cloudflare D1 bazasida saqlanadi. Bazani loyihaga "DB" nomi bilan ulang.

const JAVOB_SARLAVHA = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
const SESSIYA = "naturelle";
const SESSIYA_MUDDAT = 60 * 60 * 24 * 30; // 30 kun

class Xato extends Error { constructor(m, kod = 400) { super(m); this.kod = kod; } }
const javob = (d, kod = 200, qosh = {}) => new Response(JSON.stringify({ naturelle: 1, ...d }), { status: kod, headers: { ...JAVOB_SARLAVHA, ...qosh } });
const matn = (v, max = 300) => [...String(v ?? "").trim()].slice(0, max).join("");
const son = v => { const n = Math.round(parseFloat(v)); return Number.isFinite(n) && n > 0 ? n : 0; };
const sana = v => typeof v === "string" && /^\d{4}-\d\d-\d\d$/.test(v) ? v : "";

// Toshkent vaqti (UTC+5)
const tash = () => new Date(Date.now() + 5 * 3600 * 1000);
const bugun = () => tash().toISOString().slice(0, 10);
const vaqt = () => tash().toISOString().slice(0, 19) + "+05:00";

const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, "0")).join("");
const tasodif = n => hex(crypto.getRandomValues(new Uint8Array(n)));
const yangiId = p => p + tasodif(4);

// ---- baza ----
async function tayyorla(env) {
  if (!env.DB) throw new Xato("Baza ulanmagan. Cloudflare'da loyihaga D1 bazani DB nomi bilan ulang.", 500);
  await env.DB.batch([
    env.DB.prepare("CREATE TABLE IF NOT EXISTS kv (k TEXT PRIMARY KEY, v TEXT NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS sessiya (token TEXT PRIMARY KEY, rol TEXT NOT NULL, muddat INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS urinish (ip TEXT NOT NULL, t INTEGER NOT NULL)"),
    env.DB.prepare("CREATE TABLE IF NOT EXISTS rasm (id TEXT PRIMARY KEY, tur TEXT NOT NULL, data BLOB NOT NULL)"),
  ]);
}
async function kvOqi(env, k) { const r = await env.DB.prepare("SELECT v FROM kv WHERE k=?").bind(k).first(); return r ? JSON.parse(r.v) : null; }
async function kvYoz(env, k, v) { await env.DB.prepare("INSERT INTO kv (k,v) VALUES (?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").bind(k, JSON.stringify(v)).run(); }

async function oqi(env, url) {
  let db = await kvOqi(env, "db");
  if (!db) {
    let seed = [];
    try { const r = await env.ASSETS.fetch(new URL("/seed.json", url)); seed = (await r.json()).mahsulotlar || []; } catch (e) { }
    db = { mahsulotlar: seed, aksiyalar: [], buyurtmalar: [], kassa: [], xabarlar: [], keyingi: 1 };
    await kvYoz(env, "db", db);
  }
  return db;
}
async function ozgartir(env, url, f) { const db = await oqi(env, url); const n = await f(db); await kvYoz(env, "db", db); return n; }
const cfg = async env => (await kvOqi(env, "cfg")) || {};

// ---- parollar (PBKDF2) ----
async function hashla(parol, tuz = tasodif(16)) {
  const kalit = await crypto.subtle.importKey("raw", new TextEncoder().encode(parol), "PBKDF2", false, ["deriveBits"]);
  const bit = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: new TextEncoder().encode(tuz), iterations: 100000 }, kalit, 256);
  return tuz + ":" + hex(bit);
}
async function tekshir(parol, saqlangan) {
  if (!saqlangan) return false;
  const [tuz, h] = saqlangan.split(":");
  const yangi = (await hashla(parol, tuz)).split(":")[1];
  if (yangi.length !== h.length) return false;
  let f = 0; for (let i = 0; i < h.length; i++) f |= yangi.charCodeAt(i) ^ h.charCodeAt(i);
  return f === 0;
}

// ---- sessiya ----
const xavfsiz = req => new URL(req.url).protocol === "https:" ? "; Secure" : "";
function cookieOl(req) { const m = (req.headers.get("Cookie") || "").match(new RegExp("(?:^|;\\s*)" + SESSIYA + "=([a-f0-9]{64})")); return m ? m[1] : null; }
async function rolOl(env, req) {
  const t = cookieOl(req); if (!t) return null;
  const r = await env.DB.prepare("SELECT rol, muddat FROM sessiya WHERE token=?").bind(t).first();
  return r && r.muddat > Date.now() / 1000 ? r.rol : null;
}
async function sessiyaOch(env, req, rol) {
  const eski = cookieOl(req); if (eski) await env.DB.prepare("DELETE FROM sessiya WHERE token=?").bind(eski).run();
  const t = tasodif(32), hozir = Math.floor(Date.now() / 1000);
  await env.DB.batch([
    env.DB.prepare("DELETE FROM sessiya WHERE muddat < ?").bind(hozir),
    env.DB.prepare("INSERT INTO sessiya (token, rol, muddat) VALUES (?,?,?)").bind(t, rol, hozir + SESSIYA_MUDDAT),
  ]);
  return { "Set-Cookie": `${SESSIYA}=${t}; Path=/; Max-Age=${SESSIYA_MUDDAT}; HttpOnly; SameSite=Lax${xavfsiz(req)}` };
}

// ---- hisob-kitob ----
function yetkazish(db) { const s = db.sozlama || {}; return { turi: s.yetkazish_turi === "foiz" ? "foiz" : "summa", qiymat: parseFloat(s.yetkazish_qiymat) || 0 }; }
function yetHaqi(y, m) { if (!m) return 0; return y.turi === "foiz" ? Math.round(m * y.qiymat / 100 / 100) * 100 : Math.round(y.qiymat); }
function amaldagi(db) {
  const k = bugun();
  let ak = db.aksiyalar.filter(a => a.faol && !(a.boshlanish && a.boshlanish > k) && !(a.tugash && a.tugash < k));
  const m = {};
  for (const p of db.mahsulotlar) if (p.bor) m[p.id] = { ...p };
  for (const a of ak) if (a.turi === "chegirma" && m[a.ichida[0]]) {
    const p = m[a.ichida[0]]; if (a.narx < p.narx) { p.eski = p.narx; p.narx = a.narx; }
  }
  ak = ak.filter(a => a.ichida.every(i => m[i])).map(a => a.turi === "chegirma" ? { ...a, eski: m[a.ichida[0]].eski ?? a.eski } : { ...a });
  return [Object.values(m), ak];
}

// ---- amallar ----
async function amal(a, ctx) {
  const { env, request: req } = ctx, url = new URL(req.url);
  const POST = req.method === "POST";
  let d = {};
  if (POST && a !== "rasm") {
    if (!(req.headers.get("Content-Type") || "").includes("application/json")) throw new Xato("Noto‘g‘ri so‘rov");
    try { d = (await req.json()) || {}; } catch (e) { d = {}; }
    if (typeof d !== "object" || Array.isArray(d)) d = {};
  }
  const rol = await rolOl(env, req);
  const kerak = (...r) => { if (!r.includes(rol)) throw new Xato("Avval tizimga kiring", 401); };
  const ok = (x = {}, h) => javob({ ok: true, ...x }, 200, h);

  switch (a) {
    case "katalog": {
      const db = await oqi(env, url); const [m, ak] = amaldagi(db);
      return ok({ mahsulotlar: m, aksiyalar: ak, yetkazish: yetkazish(db) });
    }
    case "buyurtma": {
      if (!POST) throw new Xato("Noto‘g‘ri so‘rov");
      const turi = d.turi === "ulgurji" ? "ulgurji" : "chakana";
      const ism = matn(d.ism, 80), tel = matn(d.tel, 30);
      if (tel.replace(/\D/g, "").length < 9) throw new Xato("Telefon raqamini to‘liq yozing");
      if (turi === "chakana" && !ism) throw new Xato("Ismingizni yozing");
      let lat = d.lat != null ? parseFloat(d.lat) : null, lng = d.lng != null ? parseFloat(d.lng) : null;
      if (lat !== null && (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0))) lat = lng = null;
      if (turi === "chakana" && lat === null) throw new Xato("Yetkazish manzilini xaritada belgilang");
      const no = await ozgartir(env, url, db => {
        const [m, ak] = amaldagi(db);
        const mm = Object.fromEntries(m.map(p => [p.id, p]));
        const aa = Object.fromEntries(ak.filter(x => x.turi === "toplam").map(x => [x.id, x]));
        const qator = []; let jami = 0;
        const items = d.items && typeof d.items === "object" ? d.items : {};
        for (const [id, nn] of Object.entries(items)) {
          const kg = !!mm[id]?.kg;
          const n = kg ? Math.min(Math.round((parseFloat(nn) || 0) * 2) / 2, 1000) : Math.min(son(nn), 10000); if (!(n > 0)) continue;
          let q;
          if (mm[id]) { const p = mm[id]; const narx = turi === "ulgurji" ? Math.round(p.opt || p.narx) : Math.round(p.narx); q = { id, nom: p.nom, hajm: p.hajm || "", narx, son: n }; if (kg) q.kg = true; }
          else if (aa[id] && turi === "chakana") { const x = aa[id]; q = { id, nom: x.nom, hajm: "To‘plam: " + x.ichida.map(i => mm[i].nom + (mm[i].hajm ? " " + mm[i].hajm : "")).join(", "), narx: Math.round(x.narx), son: n, toplam: x.ichida }; }
          else continue;
          qator.push(q); jami += Math.round(q.narx * n);
        }
        if (!qator.length) return null;
        const yet = turi === "chakana" ? yetHaqi(yetkazish(db), jami) : 0;
        const no = db.keyingi || 1; db.keyingi = no + 1;
        db.buyurtmalar.push({ id: yangiId("b"), no, vaqt: vaqt(), turi, ism, tel, manzil: matn(d.manzil), izoh: matn(d.izoh, 500), korxona: matn(d.korxona, 120),
          davr: matn(d.davr, 60), lat, lng, items: qator, mahsulot_summa: jami, yetkazish: yet, jami: jami + yet, holat: "yangi" });
        return no;
      });
      if (!no) throw new Xato("Savat bo‘sh yoki mahsulot sotuvda yo‘q");
      return ok({ no });
    }
    case "xabar": {
      const t = matn(d.matn, 1500); if (!t) throw new Xato("Xabar matnini yozing");
      await ozgartir(env, url, db => {
        db.xabarlar.push({ id: yangiId("x"), vaqt: vaqt(), ism: matn(d.ism, 80), mavzu: matn(d.mavzu, 40), matn: t });
        db.xabarlar = db.xabarlar.slice(-300);
      });
      return ok();
    }
    case "holat":
      return ok({ rol, sozlangan: !!(await cfg(env)).admin });
    case "sozla": {
      if (!POST) throw new Xato("Noto‘g‘ri so‘rov");
      if ((await cfg(env)).admin) throw new Xato("Parollar allaqachon o‘rnatilgan");
      const ap = String(d.admin ?? ""), kp = String(d.kuryer ?? "");
      if ([...ap].length < 6 || [...kp].length < 6) throw new Xato("Parollar kamida 6 belgi bo‘lsin");
      if (ap === kp) throw new Xato("Rahbar va yetkazib beruvchi paroli har xil bo‘lsin");
      await kvYoz(env, "cfg", { admin: await hashla(ap), kuryer: await hashla(kp) });
      return ok({ rol: "admin" }, await sessiyaOch(env, req, "admin"));
    }
    case "kirish": {
      if (!POST) throw new Xato("Noto‘g‘ri so‘rov");
      const ipRaw = req.headers.get("CF-Connecting-IP") || "";
      const ip = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ipRaw))).slice(0, 16);
      const hozir = Math.floor(Date.now() / 1000);
      await env.DB.prepare("DELETE FROM urinish WHERE t < ?").bind(hozir - 900).run();
      const n = await env.DB.prepare("SELECT COUNT(*) AS n FROM urinish WHERE ip=?").bind(ip).first();
      if ((n?.n || 0) >= 8) throw new Xato("Juda ko‘p noto‘g‘ri urinish. 15 daqiqadan keyin qayta urinib ko‘ring.", 429);
      const c = await cfg(env), p = String(d.parol ?? "");
      let r = null;
      if (await tekshir(p, c.admin)) r = "admin";
      else if (await tekshir(p, c.kuryer)) r = "kuryer";
      if (!r) {
        await env.DB.prepare("INSERT INTO urinish (ip, t) VALUES (?,?)").bind(ip, hozir).run();
        await new Promise(s => setTimeout(s, 800));
        throw new Xato("Parol noto‘g‘ri", 403);
      }
      return ok({ rol: r }, await sessiyaOch(env, req, r));
    }
    case "chiqish": {
      const t = cookieOl(req); if (t) await env.DB.prepare("DELETE FROM sessiya WHERE token=?").bind(t).run();
      return ok({}, { "Set-Cookie": `${SESSIYA}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${xavfsiz(req)}` });
    }
    case "kuryer": {
      kerak("kuryer", "admin");
      const db = await oqi(env, url); const l = [];
      for (const b of [...db.buyurtmalar].reverse()) {
        if (b.holat === "bekor") continue;
        l.push({ id: b.id, no: b.no, vaqt: b.vaqt, turi: b.turi, ism: b.ism, tel: b.tel, manzil: b.manzil, izoh: b.izoh, korxona: b.korxona || "",
          holat: b.holat, lat: b.lat ?? null, lng: b.lng ?? null, items: b.items.map(i => ({ nom: i.nom, hajm: i.hajm, son: i.son, ...(i.kg ? { kg: true } : {}) })) });
        if (l.length >= 300) break;
      }
      return ok({ buyurtmalar: l });
    }
    case "admin": {
      kerak("admin"); const db = await oqi(env, url); delete db.keyingi; db.yetkazish = yetkazish(db);
      return ok(db);
    }
    case "buyurtma_holat": {
      kerak("admin", "kuryer");
      const h = String(d.holat ?? ""); const ruxsat = rol === "admin" ? ["yangi", "qabul", "yolda", "yetkazildi", "bekor"] : ["qabul", "yolda", "yetkazildi"];
      if (!ruxsat.includes(h)) throw new Xato("Bu holatga o‘tkazib bo‘lmaydi", 403);
      const t = await ozgartir(env, url, db => {
        const b = db.buyurtmalar.find(x => x.id === d.id); if (!b) return false;
        if (rol !== "admin" && b.holat === "bekor") return false;
        b.holat = h; b[h + "_vaqt"] = vaqt(); return true;
      });
      if (!t) throw new Xato("Buyurtma topilmadi", 404);
      return ok();
    }
    case "mahsulot": {
      kerak("admin");
      const nom = matn(d.nom, 80), narx = son(d.narx);
      if (!nom || !narx) throw new Xato("Nomi va narxini yozing");
      const id = await ozgartir(env, url, db => {
        const y = { nom, hajm: matn(d.hajm, 30), narx, opt: son(d.opt) || null, tur: matn(d.tur, 40) || "Boshqa", izoh: matn(d.izoh, 160), bor: !!d.bor, kg: !!d.kg };
        if (d.img) y.img = matn(d.img, 200);
        const x = db.mahsulotlar.find(p => p.id === d.id);
        if (x) { Object.assign(x, y); return x.id; }
        y.id = yangiId("m"); y.mos = []; db.mahsulotlar.push(y); return y.id;
      });
      return ok({ id });
    }
    case "mahsulot_ochir": {
      kerak("admin");
      await ozgartir(env, url, db => {
        db.mahsulotlar = db.mahsulotlar.filter(x => x.id !== d.id);
        db.aksiyalar = db.aksiyalar.filter(x => !x.ichida.includes(d.id));
      });
      return ok();
    }
    case "rasm": {
      kerak("admin");
      if (!POST) throw new Xato("Rasm yuklanmadi");
      const b = new Uint8Array(await req.arrayBuffer());
      if (!b.length) throw new Xato("Rasm yuklanmadi");
      if (b.length > 1024 * 1024) throw new Xato("Rasm juda katta");
      let tur = null;
      if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) tur = "image/jpeg";
      else if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) tur = "image/png";
      else if (b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50) tur = "image/webp";
      if (!tur) throw new Xato("Faqat JPG, PNG yoki WEBP rasm");
      const id = tasodif(8);
      await env.DB.prepare("INSERT INTO rasm (id, tur, data) VALUES (?,?,?)").bind(id, tur, b).run();
      return ok({ img: "/r/" + id });
    }
    case "aksiya": {
      kerak("admin");
      const ichida = (Array.isArray(d.ichida) ? d.ichida : []).map(String).filter(Boolean);
      const turi = d.turi === "chegirma" ? "chegirma" : "toplam", narx = son(d.narx);
      if (!ichida.length || !narx || (turi === "chegirma" && ichida.length !== 1)) throw new Xato("Mahsulot va narxni tanlang");
      await ozgartir(env, url, db => {
        const mm = Object.fromEntries(db.mahsulotlar.map(p => [p.id, p]));
        const eski = ichida.reduce((s, i) => s + Math.round(mm[i]?.narx || 0), 0);
        const y = { turi, nom: matn(d.nom, 80) || (turi === "chegirma" ? (mm[ichida[0]]?.nom || "Chegirma") : "To‘plam"),
          izoh: matn(d.izoh, 160), ichida, narx, eski, boshlanish: sana(d.boshlanish), tugash: sana(d.tugash), faol: !!d.faol };
        const x = db.aksiyalar.find(a => a.id === d.id);
        if (x) Object.assign(x, y); else { y.id = yangiId("a"); db.aksiyalar.push(y); }
      });
      return ok();
    }
    case "aksiya_ochir":
      kerak("admin"); await ozgartir(env, url, db => { db.aksiyalar = db.aksiyalar.filter(x => x.id !== d.id); }); return ok();
    case "kassa": {
      kerak("admin"); const s = son(d.summa); if (!s) throw new Xato("Summani yozing");
      await ozgartir(env, url, db => { db.kassa.push({ id: yangiId("k"), turi: d.turi === "kirim" ? "kirim" : "chiqim", summa: s, izoh: matn(d.izoh, 160), sana: sana(d.sana) || bugun() }); });
      return ok();
    }
    case "kassa_ochir":
      kerak("admin"); await ozgartir(env, url, db => { db.kassa = db.kassa.filter(x => x.id !== d.id); }); return ok();
    case "xabar_ochir":
      kerak("admin"); await ozgartir(env, url, db => { db.xabarlar = db.xabarlar.filter(x => x.id !== d.id); }); return ok();
    case "sozlama": {
      kerak("admin");
      const t = d.yetkazish_turi === "foiz" ? "foiz" : "summa", q = Math.max(0, parseFloat(d.yetkazish_qiymat) || 0);
      if (t === "foiz" && q > 100) throw new Xato("Foiz 100 dan oshmasin");
      await ozgartir(env, url, db => { db.sozlama = { yetkazish_turi: t, yetkazish_qiymat: q }; });
      return ok();
    }
    case "parol": {
      kerak("admin");
      const c = await cfg(env), kim = d.kim === "kuryer" ? "kuryer" : "admin", p = String(d.parol ?? "");
      if ([...p].length < 6) throw new Xato("Parol kamida 6 belgi bo‘lsin");
      if (await tekshir(p, c[kim === "admin" ? "kuryer" : "admin"])) throw new Xato("Ikkala parol har xil bo‘lsin");
      c[kim] = await hashla(p); await kvYoz(env, "cfg", c);
      return ok();
    }
  }
  throw new Xato("Noma’lum amal", 404);
}

export async function onRequest(ctx) {
  try {
    await tayyorla(ctx.env);
    const a = new URL(ctx.request.url).searchParams.get("a") || "";
    return await amal(a, ctx);
  } catch (e) {
    if (e instanceof Xato) return javob({ ok: false, xato: e.message }, e.kod);
    return javob({ ok: false, xato: "Serverda xatolik. Birozdan so‘ng qayta urinib ko‘ring." }, 500);
  }
}
