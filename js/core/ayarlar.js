// Marka türleri, örnek ayarlar ve ayarların doğrulanması. Saf modül.

import { planDuzenle } from "./plan.js";

export const TURLER = {
  agir: { label: "Ağır", def: 8 },
  orta: { label: "Orta", def: 10 },
  hafif: { label: "Hafif", def: 12 },
  ultra: { label: "Ultra hafif", def: 14 }
};

export const TEMALAR = ["sistem", "acik", "koyu"];

/** Aralık hedefi seçenekleri (dakika). */
export const ARALIKLAR = [15, 20, 30, 45, 60, 75, 90, 120, 150, 180, 240];

export const ORNEK = {
  brands: [
    { id: "ornek-agir", name: "Örnek ağır", type: "agir", limit: 8, fiyat: null, adet: 20 },
    { id: "ornek-hafif", name: "Örnek hafif", type: "hafif", limit: 12, fiyat: null, adet: 20 }
  ],
  active: "ornek-agir",
  warnAt: 2,
  dayStart: 0,
  sound: true,
  tema: "sistem",
  aralik: { acik: false, dk: 60 },
  plan: null,
  etiketSor: true
};

export function tamSayi(v, min, max, def) {
  v = parseInt(v, 10);
  if (isNaN(v)) return def;
  return Math.max(min, Math.min(max, v));
}

function kopya(o) { return JSON.parse(JSON.stringify(o)); }

/** Paket fiyatı: pozitif sayı (kuruş hassasiyetinde) ya da bilinmiyorsa null. */
export function fiyatDuzenle(v) {
  const n = typeof v === "number" ? v : parseFloat(v);
  if (!Number.isFinite(n) || n <= 0) return null;
  return Math.min(100000, Math.round(n * 100) / 100);
}

export const ADET_VARSAYILAN = 20;

/** Her türlü girdiyi (eski sürüm, yedek, bozuk veri) geçerli ayarlara çevirir. */
export function ayarlariDuzenle(c) {
  c = (c && typeof c === "object") ? c : {};
  const gorulen = new Set();
  const brands = Array.isArray(c.brands)
    ? c.brands
        .filter(b => b && b.id != null && b.name != null && String(b.name).trim())
        .map(b => {
          const type = TURLER[b.type] ? b.type : "orta";
          return {
            id: String(b.id).slice(0, 60),
            name: String(b.name).trim().slice(0, 40),
            type,
            limit: tamSayi(b.limit, 1, 60, TURLER[type].def),
            fiyat: fiyatDuzenle(b.fiyat),
            adet: tamSayi(b.adet, 1, 50, ADET_VARSAYILAN)
          };
        })
        .filter(b => (gorulen.has(b.id) ? false : (gorulen.add(b.id), true)))
    : [];
  const out = {
    brands: brands.length ? brands : kopya(ORNEK.brands),
    active: String(c.active || ""),
    warnAt: tamSayi(c.warnAt, 0, 5, 2),
    dayStart: tamSayi(c.dayStart, 0, 6, 0),
    sound: c.sound !== false,
    tema: TEMALAR.includes(c.tema) ? c.tema : "sistem",
    aralik: aralikDuzenle(c.aralik),
    plan: planDuzenle(c.plan),
    etiketSor: c.etiketSor !== false
  };
  if (!out.brands.some(b => b.id === out.active)) out.active = out.brands[0].id;
  return out;
}

function aralikDuzenle(a) {
  a = (a && typeof a === "object") ? a : {};
  return { acik: a.acik === true, dk: tamSayi(a.dk, 5, 480, 60) };
}

export function etkinMarka(cfg) {
  return cfg.brands.find(b => b.id === cfg.active) || cfg.brands[0];
}

/** Ayarlar hâlâ yalnızca örnek markalardan mı ibaret? */
export function ornekMi(cfg) {
  return cfg.brands.some(x => x.id.indexOf("ornek-") === 0 && x.name.indexOf("Örnek") === 0);
}
