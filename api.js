// Naturelle: server bilan aloqa. Server (api.php) topilmasa va sayt namunada ochilgan bo'lsa,
// shu brauzerning o'zida ishlaydigan namuna rejimiga o'tadi.
window.API = (() => {
  const SEED = [{"id":"yunon","nom":"Yunon yogurti","hajm":"200 g","narx":7000,"opt":6000,"tur":"Yogurtlar","izoh":"Uzumli, shakarsiz, oqsilga boy","img":"yunon","mos":["Yengil va to‘yimli nonushta","Meva va yong‘oq bilan","Sport mashg‘ulotidan keyin"],"bor":true},{"id":"malina","nom":"Malinali yogurt","hajm":"200 g","narx":7000,"opt":6000,"tur":"Yogurtlar","izoh":"Malina bo‘lakchalari bilan","img":"malina","mos":["Nonushta va tushlikka","Bolalar uchun shirinlik","Musli va yorma bilan"],"bor":true},{"id":"ichyog","nom":"Ichimlik yogurti","hajm":"","narx":10000,"opt":9000,"tur":"Yogurtlar","izoh":"Shaftoli, qulupnay va banan ta’mlari","img":"ichyog","extra":["ichyog-2","ichyog-3"],"mos":["Yo‘lda va ishda ichishga","Bolalar tushligiga","Sovutib ichiladi"],"bor":true},{"id":"yog250","nom":"Ichimlik yogurti","hajm":"250 g","narx":6000,"opt":5000,"tur":"Yogurtlar","izoh":"Shaftoli va banan ta’mlari","img":"yog250","extra":["yog250-2"],"mos":["Maktab sumkasiga","Kichik tamaddi uchun","Sovutib ichiladi"],"bor":true},{"id":"yog1l","nom":"Ichimlik yogurti","hajm":"1 litr","narx":17000,"opt":16000,"tur":"Yogurtlar","izoh":"Banan va shaftoli ta’mlari","img":"yog1l","extra":["yog1l-2"],"mos":["Butun oila uchun","Nonushta va tamaddiga","Sovutib ichiladi"],"bor":true},{"id":"qatiq1","nom":"Yog‘siz qatiq","hajm":"1 litr","narx":7000,"opt":5500,"tur":"Qatiq","izoh":"1% yog‘li, yengil","img":"qatiq1","mos":["Ichishga va ayron qilishga","Sho‘rva va mantiga","Sarimsoqli sousga"],"bor":true},{"id":"qatiq3","nom":"Yog‘li qatiq","hajm":"1000 g","narx":9000,"opt":8000,"tur":"Qatiq","izoh":"3,2% yog‘li, quyuq","img":"qatiq3","mos":["Shivit oshi va manti ustiga","Mastava va mosh xo‘rdaga","Tuxum barakka"],"bor":true},{"id":"chelak","nom":"Chelakdagi qatiq","hajm":"1000 g","narx":11000,"opt":10000,"tur":"Qatiq","izoh":"3,2% yog‘li, qopqoqli chelakda","img":"chelak","mos":["Oilaviy dasturxonga","Oshxona va kafelar uchun","Chalop va ayron uchun"],"bor":true},{"id":"chakki","nom":"Chakki","hajm":"","narx":14000,"opt":14000,"tur":"Chakki va tvorog","izoh":"Quyuq, suzilgan qatiq","img":"chakki","mos":["Chalop","Ko‘kat va sarimsoqli gazak","Issiq non bilan"],"bor":true},{"id":"tvorog","nom":"Tvorog","hajm":"1 kg","narx":33000,"opt":32000,"tur":"Chakki va tvorog","izoh":"Donador, yangi tvorog","img":"tvorog","mos":["Sirniki va zapekanka","Chuchvara va blin ichiga","Meva va asal bilan nonushta"],"bor":true},{"id":"qaymoq200","nom":"Qaymoq","hajm":"200 g","narx":13000,"opt":12000,"tur":"Qaymoq va sariyog‘","izoh":"45% yog‘li","img":"qaymoq200","mos":["Nonushtaga issiq non bilan","Choy yoniga","Bir oilaga bir kunlik"],"bor":true},{"id":"qaymoq","nom":"Qaymoq","hajm":"410 g","narx":25000,"opt":24000,"tur":"Qaymoq va sariyog‘","izoh":"45% yog‘li","img":"qaymoq","mos":["Issiq non va asal bilan","Choy yoniga","Shirin pishiriqlarga"],"bor":true},{"id":"sariyog2","nom":"Sariyog‘","hajm":"200 g","narx":20000,"opt":19000,"tur":"Qaymoq va sariyog‘","izoh":"Smetanali, 82,5% yog‘li","img":"sariyog2","mos":["Non va tost","Bo‘tqa ustiga","Pishiriqlarga"],"bor":true},{"id":"sariyog4","nom":"Sariyog‘","hajm":"400 g","narx":40000,"opt":38000,"tur":"Qaymoq va sariyog‘","izoh":"Smetanali, 82,5% yog‘li","img":"sariyog4","mos":["Palov va qovurmaga","Qatlama va patir xamiriga","Oilaviy dasturxonga"],"bor":true},{"id":"pishloq","nom":"Golland pishlog‘i","hajm":"","narx":75000,"tur":"Pishloq","izoh":"Qattiq pishloq, 45% yog‘li","img":"pishloq","mos":["Buterbrod va tost","Issiq taom va makaron ustiga","Mehmon dasturxoniga"],"bor":true}];
  const namunaMumkin = location.protocol === "file:" || /\.github\.io$/.test(location.hostname);
  let demo = null;
  async function call(a, data) {
    if (demo === null) {
      try {
        const r = await fetch("api.php?a=" + a, data === undefined ? { cache: "no-store" } : { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) });
        const j = JSON.parse(await r.text());
        if (j && j.naturelle) return j;
        throw 0;
      } catch (e) {
        if (!namunaMumkin) return { ok: false, xato: "Server bilan aloqa yo‘q. Birozdan so‘ng qayta urinib ko‘ring." };
        demo = true;
      }
    }
    if (demo) return local(a, data || {});
    return { ok: false, xato: "Server bilan aloqa yo‘q" };
  }
  async function rasm(file) {
    if (demo) return new Promise(res => { const r = new FileReader(); r.onload = () => kichrayt(r.result).then(img => res({ ok: true, img })); r.readAsDataURL(file); });
    const f = new FormData(); f.append("rasm", file);
    try { const r = await fetch("api.php?a=rasm", { method: "POST", body: f }); return await r.json(); } catch (e) { return { ok: false, xato: "Rasm yuklanmadi" }; }
  }
  function kichrayt(src) {
    return new Promise(res => { const i = new Image(); i.onload = () => { const k = Math.min(1, 700 / i.width), c = document.createElement("canvas"); c.width = i.width * k; c.height = i.height * k; c.getContext("2d").drawImage(i, 0, 0, c.width, c.height); res(c.toDataURL("image/jpeg", .8)) }; i.src = src; });
  }

  // ---- namuna rejimi ----
  const K = "naturelle-namuna";
  const yukla = () => { try { return JSON.parse(localStorage.getItem(K)) } catch (e) { return null } };
  const yoz = s => { try { localStorage.setItem(K, JSON.stringify(s)) } catch (e) { } };
  function holat() {
    let s = yukla();
    if (!s) s = { db: { mahsulotlar: (SEED || []).map(p => ({ ...p, bor: true })), aksiyalar: [], buyurtmalar: [], kassa: [], xabarlar: [], keyingi: 1 }, cfg: {}, rol: null };
    return s;
  }
  const id = p => p + Math.random().toString(16).slice(2, 10);
  const son = v => Math.max(0, Math.round(+v || 0));
  const kun = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0") };
  function amaldagi(db) {
    const b = kun();
    let ak = db.aksiyalar.filter(a => a.faol && !(a.boshlanish && a.boshlanish > b) && !(a.tugash && a.tugash < b));
    const m = {}; db.mahsulotlar.filter(p => p.bor).forEach(p => m[p.id] = { ...p });
    ak.forEach(a => { const p = m[a.ichida[0]]; if (a.turi === "chegirma" && p && a.narx < p.narx) { p.eski = p.narx; p.narx = a.narx } });
    ak = ak.filter(a => a.ichida.every(i => m[i])).map(a => a.turi === "chegirma" ? { ...a, eski: m[a.ichida[0]].eski || a.eski } : a);
    return [Object.values(m), ak];
  }
  const X = (xato, kod) => ({ ok: false, xato, kod });
  const SOZ = db => ({ tel: "+998 88 453 88 88", ish_vaqti: "Har kuni 8:00–18:00", manzil: "Xorazm viloyati, Xonqa", ...(db.sozlama || {}) });
  const aloqa = db => { const x = SOZ(db); return { tel: x.tel, ish_vaqti: x.ish_vaqti, manzil: x.manzil } };
  const yet = db => ({ turi: db.sozlama?.yetkazish_turi === "foiz" ? "foiz" : "summa", qiymat: +(db.sozlama?.yetkazish_qiymat || 0) });
  const yetHaqi = (y, m) => !m ? 0 : y.turi === "foiz" ? Math.round(m * y.qiymat / 100 / 100) * 100 : Math.round(y.qiymat);
  function local(a, d) {
    const s = holat(), db = s.db, rol = s.rol, kerak = (...r) => r.includes(rol);
    const fin = (j = {}) => { yoz(s); return { ok: true, ...j } };
    switch (a) {
      case "katalog": { const [m, ak] = amaldagi(db); return { ok: true, mahsulotlar: m, aksiyalar: ak, yetkazish: yet(db), aloqa: aloqa(db) } }
      case "buyurtma": {
        const turi = d.turi === "ulgurji" ? "ulgurji" : "chakana";
        if (String(d.tel || "").replace(/\D/g, "").length < 9) return X("Telefon raqamini to‘liq yozing");
        if (turi === "chakana" && !String(d.ism || "").trim()) return X("Ismingizni yozing");
        const lat = isFinite(+d.lat) && d.lat !== undefined ? +d.lat : null, lng = lat === null ? null : +d.lng;
        if (turi === "chakana" && lat === null) return X("Yetkazish manzilini xaritada belgilang");
        const [m, ak] = amaldagi(db), mm = Object.fromEntries(m.map(p => [p.id, p])), aa = Object.fromEntries(ak.filter(x => x.turi === "toplam").map(x => [x.id, x]));
        const items = []; let jami = 0;
        for (const [k, v] of Object.entries(d.items || {})) {
          const n = Math.min(son(v), 10000); if (!n) continue; let q;
          if (mm[k]) { const p = mm[k]; q = { id: k, nom: p.nom, hajm: p.hajm || "", narx: turi === "ulgurji" ? (p.opt || p.narx) : p.narx, son: n } }
          else if (aa[k] && turi === "chakana") { const x = aa[k]; q = { id: k, nom: x.nom, hajm: "To‘plam: " + x.ichida.map(i => mm[i].nom + (mm[i].hajm ? " " + mm[i].hajm : "")).join(", "), narx: x.narx, son: n, toplam: x.ichida } }
          else continue;
          items.push(q); jami += q.narx * n;
        }
        if (!items.length) return X("Savat bo‘sh yoki mahsulot sotuvda yo‘q");
        const ye = turi === "chakana" ? yetHaqi(yet(db), jami) : 0;
        const no = db.keyingi++;
        db.buyurtmalar.push({ id: id("b"), no, vaqt: new Date().toISOString(), turi, ism: String(d.ism || "").trim(), tel: d.tel, manzil: d.manzil || "", izoh: d.izoh || "", korxona: d.korxona || "", davr: d.davr || "", lat, lng, items, mahsulot_summa: jami, yetkazish: ye, jami: jami + ye, holat: "yangi" });
        return fin({ no });
      }
      case "xabar": if (!String(d.matn || "").trim()) return X("Xabar matnini yozing"); db.xabarlar.push({ id: id("x"), vaqt: new Date().toISOString(), ism: d.ism || "", mavzu: d.mavzu || "", matn: d.matn }); return fin();
      case "holat": if (!s.rol) { s.rol = "admin"; yoz(s) } return { ok: true, rol: s.rol, sozlangan: true }; // namunada parol so‘ralmaydi
      case "sozla":
        if (s.cfg.admin) return X("Parollar allaqachon o‘rnatilgan");
        if ((d.admin || "").length < 6 || (d.kuryer || "").length < 6) return X("Parollar kamida 6 belgi bo‘lsin");
        if (d.admin === d.kuryer) return X("Rahbar va yetkazib beruvchi paroli har xil bo‘lsin");
        s.cfg = { admin: d.admin, kuryer: d.kuryer }; s.rol = "admin"; return fin({ rol: "admin" });
      case "kirish": { const r = d.parol && d.parol === s.cfg.admin ? "admin" : d.parol && d.parol === s.cfg.kuryer ? "kuryer" : null; if (!r) return X("Parol noto‘g‘ri", 403); s.rol = r; return fin({ rol: r }) }
      case "chiqish": return fin();
      case "kuryer": if (!kerak("kuryer", "admin")) return X("Avval tizimga kiring", 401);
        return { ok: true, buyurtmalar: db.buyurtmalar.filter(b => b.holat !== "bekor").slice().reverse().map(b => ({ id: b.id, no: b.no, vaqt: b.vaqt, turi: b.turi, ism: b.ism, tel: b.tel, manzil: b.manzil, izoh: b.izoh, korxona: b.korxona, holat: b.holat, lat: b.lat, lng: b.lng, items: b.items.map(i => ({ nom: i.nom, hajm: i.hajm, son: i.son })) })) };
      case "admin": if (!kerak("admin")) return X("Avval tizimga kiring", 401); return { ok: true, ...JSON.parse(JSON.stringify(db)), yetkazish: yet(db), sozlama: SOZ(db) };
      case "sozlama": { if (!kerak("admin")) return X("Avval tizimga kiring", 401); const y = {};
        if ("yetkazish_turi" in d) { y.yetkazish_turi = d.yetkazish_turi === "foiz" ? "foiz" : "summa"; y.yetkazish_qiymat = Math.max(0, +d.yetkazish_qiymat || 0); if (y.yetkazish_turi === "foiz" && y.yetkazish_qiymat > 100) return X("Foiz 100 dan oshmasin") }
        for (const k of ["tel", "ish_vaqti", "manzil"]) if (k in d) { y[k] = String(d[k] || "").trim(); if (!y[k]) return X("Bo‘sh qoldirib bo‘lmaydi") }
        for (const k of ["tg_token", "tg_rahbar", "tg_kuryer"]) if (k in d) y[k] = String(d[k] || "").trim();
        db.sozlama = { ...(db.sozlama || {}), ...y }; return fin() }
      case "tg_chatlar": case "tg_sinov": return X("Namuna rejimida Telegram ishlamaydi. Hostingga yuklangach sinab ko‘ring");
      case "buyurtma_holat": {
        if (!kerak("admin", "kuryer")) return X("Avval tizimga kiring", 401);
        const ok = rol === "admin" ? ["yangi", "qabul", "yolda", "yetkazildi", "bekor"] : ["qabul", "yolda", "yetkazildi"];
        if (!ok.includes(d.holat)) return X("Bu holatga o‘tkazib bo‘lmaydi");
        const b = db.buyurtmalar.find(b => b.id === d.id); if (!b || (rol !== "admin" && b.holat === "bekor")) return X("Buyurtma topilmadi");
        b.holat = d.holat; b[d.holat + "_vaqt"] = new Date().toISOString(); return fin();
      }
      case "mahsulot": {
        if (!kerak("admin")) return X("Avval tizimga kiring", 401);
        if (!String(d.nom || "").trim() || !son(d.narx)) return X("Nomi va narxini yozing");
        const y = { nom: d.nom.trim(), hajm: d.hajm || "", narx: son(d.narx), opt: son(d.opt) || null, tur: d.tur || "Boshqa", izoh: d.izoh || "", bor: !!d.bor };
        if (d.img) y.img = d.img;
        const x = db.mahsulotlar.find(p => p.id === d.id); if (x) Object.assign(x, y); else db.mahsulotlar.push({ ...y, id: id("m"), mos: [] });
        return fin();
      }
      case "mahsulot_ochir": if (!kerak("admin")) return X("Avval tizimga kiring", 401); db.mahsulotlar = db.mahsulotlar.filter(p => p.id !== d.id); db.aksiyalar = db.aksiyalar.filter(x => !x.ichida.includes(d.id)); return fin();
      case "aksiya": {
        if (!kerak("admin")) return X("Avval tizimga kiring", 401);
        const ichida = (d.ichida || []).filter(Boolean), turi = d.turi === "chegirma" ? "chegirma" : "toplam", narx = son(d.narx);
        if (!ichida.length || !narx || (turi === "chegirma" && ichida.length !== 1)) return X("Mahsulot va narxni tanlang");
        const mm = Object.fromEntries(db.mahsulotlar.map(p => [p.id, p]));
        const y = { turi, nom: d.nom || (turi === "chegirma" ? mm[ichida[0]]?.nom : "To‘plam"), izoh: d.izoh || "", ichida, narx, eski: ichida.reduce((t, i) => t + (mm[i]?.narx || 0), 0), boshlanish: d.boshlanish || "", tugash: d.tugash || "", faol: !!d.faol };
        const x = db.aksiyalar.find(a => a.id === d.id); if (x) Object.assign(x, y); else db.aksiyalar.push({ ...y, id: id("a") });
        return fin();
      }
      case "aksiya_ochir": if (!kerak("admin")) return X("Avval tizimga kiring", 401); db.aksiyalar = db.aksiyalar.filter(x => x.id !== d.id); return fin();
      case "kassa": if (!kerak("admin")) return X("Avval tizimga kiring", 401); if (!son(d.summa)) return X("Summani yozing");
        db.kassa.push({ id: id("k"), turi: d.turi === "kirim" ? "kirim" : "chiqim", summa: son(d.summa), izoh: d.izoh || "", sana: d.sana || kun() }); return fin();
      case "kassa_ochir": if (!kerak("admin")) return X("Avval tizimga kiring", 401); db.kassa = db.kassa.filter(x => x.id !== d.id); return fin();
      case "xabar_ochir": if (!kerak("admin")) return X("Avval tizimga kiring", 401); db.xabarlar = db.xabarlar.filter(x => x.id !== d.id); return fin();
      case "parol": { if (!kerak("admin")) return X("Avval tizimga kiring", 401); if ((d.parol || "").length < 6) return X("Parol kamida 6 belgi bo‘lsin");
        const kim = d.kim === "kuryer" ? "kuryer" : "admin"; if (s.cfg[kim === "admin" ? "kuryer" : "admin"] === d.parol) return X("Ikkala parol har xil bo‘lsin"); s.cfg[kim] = d.parol; return fin() }
    }
    return X("Noma’lum amal");
  }
  return { call, rasm, get namuna() { return demo === true } };
})();
window.imgSrc = x => /^(data:|img\/|https?:)/.test(x) ? x : "img/" + x + ".jpg";
window.som = n => String(Math.round(n || 0)).replace(/\B(?=(\d{3})+$)/g, " ") + " so‘m";
window.esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
