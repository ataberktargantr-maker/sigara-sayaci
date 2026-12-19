// Cihazdaki depolama. Önce IndexedDB; açılamazsa localStorage; o da yoksa yalnızca bellek.
// Hiçbir veri cihazdan çıkmaz. Service worker güncellemeleri bu verilere dokunmaz.

import { yedekCoz, yedekOlustur, birlestir } from "./core/yedek.js";
import { ANAHTAR } from "./core/anahtarlar.js";

const DB_AD = "sigara-sayaci";
const DB_SURUM = 1;
const LS_ANAHTAR = ANAHTAR.VERI;               // localStorage yedek modu
const ESKI_LS = ANAHTAR.ESKI_VERI;            // eski tarayıcı sürümünün anahtarı

let mod = "bellek";                            // idb | local | bellek
let db = null;
const ayna = { ayarlar: null, kayitlar: new Map(), istekler: new Map() };
let zincir = Promise.resolve();
let hataBildir = () => {};
let tasinan = 0;

export function hataDinle(fn) { hataBildir = fn; }
export function modu() { return mod; }
export function tasinanSayisi() { return tasinan; }

function kopya(v) { return v == null ? v : JSON.parse(JSON.stringify(v)); }

function zamanAsimi(p, ms) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => rej(new Error("zaman aşımı")), ms);
    p.then(v => { clearTimeout(t); res(v); }, e => { clearTimeout(t); rej(e); });
  });
}

function idbAc() {
  return new Promise((res, rej) => {
    if (typeof indexedDB === "undefined") { rej(new Error("IndexedDB yok")); return; }
    let req;
    try { req = indexedDB.open(DB_AD, DB_SURUM); } catch (e) { rej(e); return; }
    req.onupgradeneeded = (ev) => {
      const d = req.result;
      // Şema yükseltmeleri sırayla; eski adımlar silinmez.
      if (ev.oldVersion < 1) {
        d.createObjectStore("kv", { keyPath: "k" });
        d.createObjectStore("kayitlar", { keyPath: "id" }).createIndex("gun", "gun");
        d.createObjectStore("istekler", { keyPath: "id" }).createIndex("gun", "gun");
      }
    };
    req.onsuccess = () => {
      const d = req.result;
      d.onversionchange = () => { d.close(); db = null; };
      d.onclose = () => { db = null; };
      res(d);
    };
    req.onerror = () => rej(req.error || new Error("IndexedDB açılamadı"));
  });
}

function hepsiniOku(store) {
  return new Promise((res, rej) => {
    const r = db.transaction(store, "readonly").objectStore(store).getAll();
    r.onsuccess = () => res(r.result || []);
    r.onerror = () => rej(r.error);
  });
}

function lsCalisir() {
  try {
    const k = "__sigara_deneme__";
    localStorage.setItem(k, "1");
    localStorage.removeItem(k);
    return true;
  } catch (e) { return false; }
}

function anlik() {
  return {
    ayarlar: ayna.ayarlar,
    kayitlar: Array.from(ayna.kayitlar.values()).sort((a, b) => a.t - b.t),
    istekler: Array.from(ayna.istekler.values()).sort((a, b) => a.t - b.t)
  };
}

function aynayiDoldur(v) {
  if (v.ayarlar) ayna.ayarlar = v.ayarlar;
  v.kayitlar.forEach(e => ayna.kayitlar.set(e.id, e));
  (v.istekler || []).forEach(e => ayna.istekler.set(e.id, e));
}

function lsYaz() {
  localStorage.setItem(LS_ANAHTAR, JSON.stringify(yedekOlustur(anlik())));
}

async function idbIslem(ops) {
  if (!db) db = await idbAc();
  const stores = Array.from(new Set(ops.map(o => o[0])));
  return new Promise((res, rej) => {
    let t;
    try { t = db.transaction(stores, "readwrite"); }
    catch (e) { db = null; rej(e); return; }
    for (const [s, op, v] of ops) {
      const os = t.objectStore(s);
      if (op === "clear") os.clear(); else os[op](v);
    }
    // İstekler verildi: işlemi beklemeden tamamla ki hemen ardından kapanan sayfada da yazılsın.
    if (t.commit) { try { t.commit(); } catch (e) {} }
    t.oncomplete = () => res();
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error || new Error("İşlem iptal edildi"));
  });
}

const bekleyen = new Set();

function izle(p) {
  const q = p.catch(e => { hataBildir(e); });
  bekleyen.add(q);
  q.then(() => bekleyen.delete(q));
  return q;
}

function kaydet(ops) {
  if (mod === "bellek") return Promise.resolve();
  if (mod === "local") {
    // localStorage yazımı eşzamanlıdır; zincir yalnızca sırayı korur, bir hata sonrakileri durdurmaz.
    zincir = zincir.then(() => lsYaz()).catch(e => { hataBildir(e); });
    return zincir;
  }
  // IndexedDB işlemi hemen başlatılır: aynı depoya yazan işlemleri tarayıcı açılış sırasıyla yürütür.
  // Bir öncekinin bitmesini beklemek, hemen ardından sayfa kapanırsa son değişikliğin kaybolmasına yol açardı.
  return izle(idbIslem(ops).catch(async (e) => {
    // Safari'de arka planda kopan bağlantı: bir kez yeniden açıp dene
    if (e && e.name === "QuotaExceededError") throw e;
    db = null;
    await idbIslem(ops);
  }));
}

/** Açılış: verileri yükler, varsa eski verileri taşır, anlık görüntüyü döndürür. */
export async function ac() {
  try {
    db = await zamanAsimi(idbAc(), 6000);
    const [kv, kayitlar, istekler] = await Promise.all([hepsiniOku("kv"), hepsiniOku("kayitlar"), hepsiniOku("istekler")]);
    kv.forEach(r => { if (r.k === "ayarlar") ayna.ayarlar = r.v; });
    kayitlar.forEach(e => ayna.kayitlar.set(e.id, e));
    istekler.forEach(e => ayna.istekler.set(e.id, e));
    mod = "idb";
  } catch (e) {
    db = null;
    if (lsCalisir()) {
      mod = "local";
      try {
        const raw = localStorage.getItem(LS_ANAHTAR);
        if (raw) aynayiDoldur(yedekCoz(raw));
      } catch (err) { /* bozuk veri: boş başla, ham veri yerinde kalır */ }
    } else {
      mod = "bellek";
    }
  }
  await eskileriTasi();
  return anlik();
}

/** localStorage'da kalmış veriyi (önceki yedek mod ya da eski sürüm) IndexedDB'ye taşır. */
async function eskileriTasi() {
  if (!lsCalisir()) return;
  const kaynaklar = [];
  if (mod === "idb") kaynaklar.push(LS_ANAHTAR);
  kaynaklar.push(ESKI_LS);
  for (const anahtar of kaynaklar) {
    let raw = null;
    try { raw = localStorage.getItem(anahtar); } catch (e) { continue; }
    if (!raw) continue;
    let gelen;
    try { gelen = yedekCoz(raw); } catch (e) { continue; }
    const s = birlestir(anlik(), gelen, !!ayna.ayarlar);
    ayna.ayarlar = s.ayarlar || ayna.ayarlar;
    s.yeniKayit.forEach(e => ayna.kayitlar.set(e.id, e));
    s.yeniIstek.forEach(e => ayna.istekler.set(e.id, e));
    tasinan += s.yeniKayit.length;
    const ops = [];
    if (ayna.ayarlar) ops.push(["kv", "put", { k: "ayarlar", v: kopya(ayna.ayarlar) }]);
    s.yeniKayit.forEach(e => ops.push(["kayitlar", "put", e]));
    s.yeniIstek.forEach(e => ops.push(["istekler", "put", e]));
    try {
      if (mod === "idb") { if (ops.length) await idbIslem(ops); }
      else lsYaz();
      // Taşındı: eski sürümün ham verisi silinmeden kenara alınır, tekrar taşınmaz.
      if (anahtar === ESKI_LS) localStorage.setItem(ESKI_LS + "-tasindi", raw);
      localStorage.removeItem(anahtar);
    } catch (e) { /* bir sonraki açılışta yeniden denenir */ }
  }
}

export function ayarYaz(cfg) {
  ayna.ayarlar = kopya(cfg);
  return kaydet([["kv", "put", { k: "ayarlar", v: kopya(cfg) }]]);
}
export function kayitYaz(e) {
  ayna.kayitlar.set(e.id, kopya(e));
  return kaydet([["kayitlar", "put", kopya(e)]]);
}
export function kayitSil(id) {
  ayna.kayitlar.delete(id);
  return kaydet([["kayitlar", "delete", id]]);
}
export function istekYaz(e) {
  ayna.istekler.set(e.id, kopya(e));
  return kaydet([["istekler", "put", kopya(e)]]);
}
export function istekSil(id) {
  ayna.istekler.delete(id);
  return kaydet([["istekler", "delete", id]]);
}

/** Toplu yazma: içe aktarma. `temizle` true ise mevcut her şey silinir (üzerine yaz). */
export function topluYaz({ ayarlar, kayitlar, istekler }, temizle) {
  const ops = [];
  if (temizle) {
    ayna.kayitlar.clear(); ayna.istekler.clear();
    ops.push(["kayitlar", "clear"], ["istekler", "clear"]);
  }
  if (ayarlar) { ayna.ayarlar = kopya(ayarlar); ops.push(["kv", "put", { k: "ayarlar", v: kopya(ayarlar) }]); }
  (kayitlar || []).forEach(e => { ayna.kayitlar.set(e.id, e); ops.push(["kayitlar", "put", kopya(e)]); });
  (istekler || []).forEach(e => { ayna.istekler.set(e.id, e); ops.push(["istekler", "put", kopya(e)]); });
  return kaydet(ops);
}

/** Bekleyen tüm yazmalar bitene kadar bekler (güncellemeden önce çağrılır). */
export function bosalt() { return Promise.all(Array.from(bekleyen).concat(zincir.catch(() => {}))); }

export async function kaliciIste() {
  try {
    if (navigator.storage && navigator.storage.persisted) {
      if (await navigator.storage.persisted()) return true;
      if (navigator.storage.persist) return await navigator.storage.persist();
    }
  } catch (e) {}
  return false;
}
export async function kaliciMi() {
  try { return !!(navigator.storage && navigator.storage.persisted && await navigator.storage.persisted()); }
  catch (e) { return false; }
}
