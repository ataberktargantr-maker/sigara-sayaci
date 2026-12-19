// Yedek dosyası biçimi, eski biçimlerin yükseltilmesi ve birleştirme. Saf modül.
//
// Şema geçmişi:
//   0  Eski tarayıcı (artifact) sürümü. İki biçimde gelebilir:
//        {cfg, days: {"YYYY-AA-GG": {id: {t, b, n, l}}}}           (localStorage)
//        {cfg, days: [{date, entries: {id: {t, b, n, l}}}]}         (veritabanı belgeleri)
//      İsteğe bağlı olarak {uygulama: "sigara-sayaci", sema: 0, ...} ile sarılı olabilir.
//   1  Bu uygulama: {uygulama, sema: 1, olusturma, ayarlar, kayitlar: [{id,t,gun,b,n,l}], istekler: []}
//   2  Kayıtlara isteğe bağlı alanlar eklendi: f (sigara başı TL, içildiği andaki fiyat),
//      g ("Neden içtin?" etiketi, bkz. core/etiketler.js).
//      Ayarlarda markalara fiyat/adet eklendi. Eski yedeklerde bu alanlar yoktur; varsayılanlar kullanılır.
//   3  "İçmedim" kayıtlarına isteğe bağlı g (etiket) eklendi; kayıtlarda l (limit) 0 olabilir
//      (bırakma hedefli azaltma planı). Eski yedeklerde bu alanlar yoktur.
//
// Yeni bir şema eklenirken: SEMA'yı artır, YUKSELT'e bir adım ekle, eski adımları asla silme.

import { ayarlariDuzenle } from "./ayarlar.js";
import { ETIKET_AD } from "./etiketler.js";

export const UYGULAMA = "sigara-sayaci";
export const SEMA = 3;

const GUN_RE = /^\d{4}-\d{2}-\d{2}$/;

export class YedekHatasi extends Error {}

function metinKimlik(v) { return String(v).slice(0, 60); }

/** Tek bir kaydı doğrular; geçersizse null döner. */
export function kayitDuzenle(e, gun) {
  if (!e || typeof e !== "object") return null;
  const t = Number(e.t);
  if (!Number.isFinite(t) || t <= 0) return null;
  const g = gun || e.gun;
  if (typeof g !== "string" || !GUN_RE.test(g)) return null;
  if (e.id == null || e.id === "") return null;
  const out = { id: metinKimlik(e.id), t, gun: g };
  if (e.b != null) out.b = metinKimlik(e.b);
  if (e.n != null) out.n = String(e.n).slice(0, 40);
  const l = parseInt(e.l, 10);
  if (l >= 0 && l <= 60) out.l = l;
  const f = Number(e.f);
  if (e.f != null && Number.isFinite(f) && f >= 0 && f <= 10000) out.f = Math.round(f * 10000) / 10000;
  if (typeof e.g === "string" && Object.prototype.hasOwnProperty.call(ETIKET_AD, e.g)) out.g = e.g;
  return out;
}

export function istekDuzenle(e) {
  if (!e || typeof e !== "object") return null;
  const t = Number(e.t);
  if (!Number.isFinite(t) || t <= 0) return null;
  if (typeof e.gun !== "string" || !GUN_RE.test(e.gun) || e.id == null) return null;
  const out = { id: metinKimlik(e.id), t, gun: e.gun };
  if (typeof e.g === "string" && Object.prototype.hasOwnProperty.call(ETIKET_AD, e.g)) out.g = e.g;
  return out;
}

// Her adım bir önceki şemadaki nesneyi alır, bir sonrakini döner.
const YUKSELT = {
  0: (o) => {
    const kayitlar = [];
    let atlanan = 0;
    const ekle = (gun, entries) => {
      if (!entries || typeof entries !== "object") return;
      for (const id of Object.keys(entries)) {
        const v = entries[id];
        if (v === null) continue; // eski sürümde silinmiş kayıt
        const e = kayitDuzenle(Object.assign({}, v, { id }), gun);
        if (e) kayitlar.push(e); else atlanan++;
      }
    };
    const days = o.days;
    if (Array.isArray(days)) {
      for (const d of days) if (d && typeof d.date === "string") ekle(d.date, d.entries);
    } else if (days && typeof days === "object") {
      for (const gun of Object.keys(days)) ekle(gun, days[gun]);
    }
    return {
      uygulama: UYGULAMA,
      sema: 1,
      olusturma: o.olusturma || null,
      ayarlar: o.cfg ? ayarlariDuzenle(o.cfg) : null,
      kayitlar,
      istekler: [],
      _atlanan: atlanan
    };
  },
  // 1 → 2: yeni alanlar isteğe bağlı; veri olduğu gibi taşınır.
  1: (o) => Object.assign({}, o, { sema: 2 }),
  // 2 → 3: yeni alanlar isteğe bağlı; veri olduğu gibi taşınır.
  2: (o) => Object.assign({}, o, { sema: 3 })
};

/** Metni veya nesneyi okuyup güncel şemaya yükseltir. Hata mesajları kullanıcıya gösterilir. */
export function yedekCoz(girdi) {
  let o = girdi;
  if (typeof girdi === "string") {
    const temiz = girdi.replace(/^﻿/, "").trim();
    if (!temiz) throw new YedekHatasi("Dosya boş.");
    try { o = JSON.parse(temiz); }
    catch (e) { throw new YedekHatasi("Bu bir JSON yedek dosyası değil."); }
  }
  if (Array.isArray(o)) {
    // Yalnızca gün belgelerinden oluşan bir liste
    o = { days: o };
  }
  if (!o || typeof o !== "object") throw new YedekHatasi("Bu dosya tanınmadı.");

  let sema;
  if (o.uygulama === UYGULAMA && Number.isInteger(o.sema)) sema = o.sema;
  else if (o.uygulama != null && o.uygulama !== UYGULAMA) throw new YedekHatasi("Bu dosya başka bir uygulamaya ait.");
  else if ("cfg" in o || "days" in o) sema = 0;
  else throw new YedekHatasi("Bu dosya tanınmadı. Sigara Sayacı yedeği olduğundan emin ol.");

  if (sema > SEMA) throw new YedekHatasi("Bu yedek uygulamanın daha yeni bir sürümünden. Önce uygulamayı güncelle.");
  if (sema < 0) throw new YedekHatasi("Bu dosya tanınmadı.");

  const kaynakSema = sema;
  let atlanan = 0;
  while (sema < SEMA) {
    o = YUKSELT[sema](o);
    atlanan += o._atlanan || 0;
    delete o._atlanan;
    sema = o.sema;
  }

  // Güncel şemada son doğrulama (dosya elle düzenlenmiş olabilir)
  const kayitlar = [];
  for (const e of Array.isArray(o.kayitlar) ? o.kayitlar : []) {
    const d = kayitDuzenle(e);
    if (d) kayitlar.push(d); else atlanan++;
  }
  const istekler = [];
  for (const e of Array.isArray(o.istekler) ? o.istekler : []) {
    const d = istekDuzenle(e);
    if (d) istekler.push(d); else atlanan++;
  }
  kayitlar.sort((a, b) => a.t - b.t);
  istekler.sort((a, b) => a.t - b.t);
  return {
    kaynakSema,
    ayarlar: o.ayarlar ? ayarlariDuzenle(o.ayarlar) : null,
    kayitlar,
    istekler,
    atlanan,
    olusturma: typeof o.olusturma === "string" ? o.olusturma : null
  };
}

/** Güncel durumdan yedek nesnesi üretir. */
export function yedekOlustur({ ayarlar, kayitlar, istekler }, simdi = new Date()) {
  return {
    uygulama: UYGULAMA,
    sema: SEMA,
    olusturma: simdi.toISOString(),
    ayarlar,
    kayitlar: kayitlar.slice().sort((a, b) => a.t - b.t),
    istekler: (istekler || []).slice().sort((a, b) => a.t - b.t)
  };
}

/**
 * Birleştirme: aynı kimlikli kayıtlar bir kez tutulur (cihazdaki kalır), yeni kayıtlar eklenir.
 * Ayarlar: cihazdaki ayarlar hiç kaydedilmemişse (yalnızca örnek markalar) yedektekiler alınır;
 * aksi halde cihazdaki ayarlar korunur, yedekte olup cihazda olmayan markalar eklenir.
 */
export function birlestir(mevcut, gelen, ayarlarKayitli) {
  const idler = new Set(mevcut.kayitlar.map(e => e.id));
  const yeniKayit = gelen.kayitlar.filter(e => !idler.has(e.id));
  const istekIdler = new Set((mevcut.istekler || []).map(e => e.id));
  const yeniIstek = (gelen.istekler || []).filter(e => !istekIdler.has(e.id));

  let ayarlar = mevcut.ayarlar;
  let eklenenMarka = 0;
  if (gelen.ayarlar) {
    if (!ayarlarKayitli) {
      ayarlar = gelen.ayarlar;
    } else {
      const markaIdler = new Set(mevcut.ayarlar.brands.map(b => b.id));
      const ek = gelen.ayarlar.brands.filter(b => !markaIdler.has(b.id) && b.id.indexOf("ornek-") !== 0);
      eklenenMarka = ek.length;
      if (ek.length) ayarlar = ayarlariDuzenle(Object.assign({}, mevcut.ayarlar, { brands: mevcut.ayarlar.brands.concat(ek) }));
    }
  }
  return {
    ayarlar,
    yeniKayit,
    yeniIstek,
    eklenenMarka,
    kayitlar: mevcut.kayitlar.concat(yeniKayit).sort((a, b) => a.t - b.t),
    istekler: (mevcut.istekler || []).concat(yeniIstek).sort((a, b) => a.t - b.t)
  };
}
