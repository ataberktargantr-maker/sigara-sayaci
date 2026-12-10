// Bilgi sayfalarında kaynak gösterimi: kısa atıf, kaynak bağlantıları, "Kaynakta ne yazıyor?" alıntıları
// ve sayfa sonundaki kaynak listesi. Destek ve Rehber sayfaları birlikte kullanır.

import { esc } from "./ortak.js";

/** 2026-12-10 → 10.12.2026 */
export const tarih = (g) => { const p = g.split("-"); return p[2] + "." + p[1] + "." + p[0]; };

/** Alıntının dili: kaynakta yazıyorsa o, yoksa Türkiye kamu siteleri Türkçe, diğerleri İngilizce. */
export const dil = (k) => k.dil || (/\.gov\.tr\/|\/\/tr\.wikipedia\.org\//.test(k.url) ? "tr" : "en");

export function kaynakLinki(k) {
  return '<a class="kaynak-link" href="' + esc(k.url) + '" target="_blank" rel="noopener">' + esc(k.kisa) + "</a>";
}

/** Metnin yanına kısa atıf: (NCI, 2022; NHS). Kaynağı olmayan maddede boş. */
export function atif(m, kaynaklar) {
  if (!m.kaynak.length) return "";
  const adlar = [];
  m.kaynak.forEach((x) => { const a = kaynaklar[x.id].kisa; if (adlar.indexOf(a) < 0) adlar.push(a); });
  return ' <span class="atif">(' + adlar.map(esc).join("; ") + ")</span>";
}

/** Maddelerdeki alıntılar, açılır kutuda. Hesapla bulunan sayıların açıklaması da burada yazar. */
export function alintilar(maddeler, kaynaklar, baslik) {
  const parcalar = [], gorulen = new Set();
  for (const m of maddeler) {
    for (const x of m.kaynak) {
      const anahtar = x.id + "|" + x.alinti;
      if (gorulen.has(anahtar)) continue;
      gorulen.add(anahtar);
      const k = kaynaklar[x.id];
      parcalar.push('<blockquote lang="' + dil(k) + '"><p>' + esc(x.alinti) + "</p><cite>" + esc(k.kisa) + "</cite></blockquote>");
    }
    for (const [sayi, aciklama] of Object.entries(m.turetilen || {})) {
      parcalar.push('<p class="turetilen"><b>' + esc(sayi) + ":</b> " + esc(aciklama) + "</p>");
    }
  }
  if (!parcalar.length) return "";
  return '<details class="alinti"><summary>' + (baslik || "Kaynakta ne yazıyor?") + "</summary>" + parcalar.join("") + "</details>";
}

/** "Kaynak:" satırı; her kaynak bir kez. Kaynağı olmayan maddeler atlanır. */
export function kaynakSatiri(maddeler, kaynaklar) {
  const idler = [];
  maddeler.forEach((m) => m.kaynak.forEach((x) => { if (idler.indexOf(x.id) < 0) idler.push(x.id); }));
  if (!idler.length) return "";
  return '<div class="zc-kaynak"><span>Kaynak:</span>' + idler.map((id) => kaynakLinki(kaynaklar[id])).join("") + "</div>";
}

/** Sayfa sonundaki kaynak listesi: ad, yayın ve erişim tarihi, bilgilerin son kontrolü. */
export function kaynakListesi(dosyalar, baslikId) {
  const gorulen = new Set(), satirlar = [];
  let son = "";
  for (const dosya of dosyalar) {
    if (dosya.guncelleme > son) son = dosya.guncelleme;
    for (const x of Object.values(dosya.kaynaklar)) {
      if (gorulen.has(x.url)) continue;
      gorulen.add(x.url);
      satirlar.push("<li>" + '<a class="kaynak-link" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.ad) + "</a>" +
        "<small>" + (x.yayin ? "Yayın/gözden geçirme: " + tarih(x.yayin) + " · " : "Sayfada tarih yok · ") + "erişim: " + tarih(x.erisim) + "</small></li>");
    }
  }
  return '<section class="card kaynaklar" aria-labelledby="' + baslikId + '">' +
    '<div class="card-head"><h2 id="' + baslikId + '">Kaynaklar</h2></div>' +
    "<ul>" + satirlar.join("") + "</ul>" +
    '<p class="hint">Bilgilerin son kontrolü: ' + tarih(son) + ". Bağlantılar internet gerektirir.</p>" +
    "</section>";
}
