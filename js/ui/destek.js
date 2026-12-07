// Destek sayfası: son sigaradan bu yana geçen süreye göre sağlık zaman çizelgesi, bırakma desteği
// (ALO 171, poliklinikler) ve yoksunluk belirtileri. Bilgiler data/saglik.json ve data/destek.json'dan gelir.

import { D, sonKayit } from "../durum.js";
import { veriYukle } from "../veri.js";
import { $, esc, hhmm } from "./ortak.js";

let saglik = null;      // data/saglik.json
let destek = null;      // data/destek.json
let hata = false;

/** Süreyi okunur yazar: 45 dk, 3 sa 20 dk, 5 gün, 4 ay, 2 yıl. */
export function sureMetni(ms) {
  const dk = Math.floor(ms / 60000);
  if (dk < 60) return Math.max(0, dk) + " dk";
  const sa = Math.floor(dk / 60);
  if (sa < 48) return sa + " sa" + (dk % 60 ? " " + (dk % 60) + " dk" : "");
  const gun = Math.floor(sa / 24);
  if (gun < 60) return gun + " gün";
  if (gun < 730) return Math.floor(gun / 30) + " ay";
  return Math.floor(gun / 365) + " yıl";
}

const tarih = (g) => { const p = g.split("-"); return p[2] + "." + p[1] + "." + p[0]; };
const dil = (id) => (/^(who|nci|nhs)/.test(id) ? "en" : "tr");

function kaynakLinki(k) {
  return '<a class="kaynak-link" href="' + esc(k.url) + '" target="_blank" rel="noopener">' + esc(k.kisa) + "</a>";
}

/** Metnin yanına kısa atıf: (NCI, 2022; NHS) */
function atif(m, kaynaklar) {
  return ' <span class="atif">(' + m.kaynak.map((x) => esc(kaynaklar[x.id].kisa)).join("; ") + ")</span>";
}

/** Bir kartın maddelerindeki alıntılar, açılır kutuda. */
function alintilar(maddeler, kaynaklar, baslik) {
  const parcalar = [];
  for (const m of maddeler) {
    for (const x of m.kaynak) {
      parcalar.push('<blockquote lang="' + dil(x.id) + '"><p>' + esc(x.alinti) + "</p><cite>" + esc(kaynaklar[x.id].kisa) +
        (m.turetilen ? " · " + esc(Object.values(m.turetilen)[0]) : "") + "</cite></blockquote>");
    }
  }
  return '<details class="alinti"><summary>' + (baslik || "Kaynakta ne yazıyor?") + "</summary>" + parcalar.join("") + "</details>";
}

function kaynakSatiri(maddeler, kaynaklar) {
  const idler = [];
  maddeler.forEach((m) => m.kaynak.forEach((x) => { if (idler.indexOf(x.id) < 0) idler.push(x.id); }));
  return '<div class="zc-kaynak"><span>Kaynak:</span>' + idler.map((id) => kaynakLinki(kaynaklar[id])).join("") + "</div>";
}

function zamanHTML() {
  const k = saglik.kaynaklar;
  const maddeler = saglik.zaman.map((z) => {
    if (z.dogrulanamadi) {
      // Kaynağı olmayan süre: bilgi verilmez, ilerleme de işaretlenmez.
      return '<li class="zc dogrulanamadi"><div class="zc-ust"><b class="zc-sure">' + esc(z.sure) + "</b></div>" +
        '<p class="zc-metin"><b>Doğrulanamadı.</b> ' + esc(z.metin.replace(/^Doğrulanamadı\.\s*/, "")) + "</p></li>";
    }
    return '<li class="zc" data-dk="' + z.dk + '">' +
      '<div class="zc-ust"><b class="zc-sure">' + esc(z.sure) + '</b><span class="zc-durum"></span></div>' +
      '<p class="zc-metin">' + esc(z.metin) + "</p>" +
      kaynakSatiri([z], k) + alintilar([z], k) +
    "</li>";
  }).join("");
  return "" +
    '<section class="card zc-kart" aria-labelledby="h-zaman">' +
      '<div class="card-head"><h2 id="h-zaman">Sağlık zaman çizelgesi</h2></div>' +
      '<div class="zc-gecen"><span>Son sigaradan bu yana</span><b id="zc-gecen">–</b><small id="zc-son"></small></div>' +
      '<p class="hint">Süreler sigarayı tamamen bıraktıktan sonrasını anlatır; burada son kaydından bu yana geçen süreye göre işaretlenir. ' +
        "Genel bilgidir, kişiden kişiye değişir ve tıbbi tavsiye yerine geçmez.</p>" +
      '<ol class="zc-liste">' + maddeler + "</ol>" +
      '<p class="hint">' + esc(saglik.dogrulanamayan_not) + "</p>" +
    "</section>";
}

function hatlarHTML() {
  const k = destek.kaynaklar;
  const bloklar = destek.hatlar.map((h) =>
    '<div class="hat">' +
      '<h3 class="hat-ad">' + esc(h.ad) + "</h3>" +
      '<div class="hat-tel"><span class="hat-no">' + esc(h.tel) + '</span><a class="btn primary" href="tel:' + esc(h.tel) + '">' + esc(h.eylem) + "</a></div>" +
      '<ul class="hat-maddeler">' + h.maddeler.map((m) => "<li>" + esc(m.metin) + atif(m, k) + "</li>").join("") + "</ul>" +
      (h.baglanti ? '<a class="kaynak-link" href="' + esc(h.baglanti.url) + '" target="_blank" rel="noopener">' + esc(h.baglanti.ad) + "</a>" : "") +
    "</div>").join("");
  const tum = [].concat(...destek.hatlar.map((h) => h.maddeler));
  return '<section class="card" aria-labelledby="h-hatlar">' +
    '<div class="card-head"><h2 id="h-hatlar">Bırakma desteği</h2></div>' +
    bloklar + kaynakSatiri(tum, k) + alintilar(tum, k) +
    "</section>";
}

function yoksunlukHTML() {
  const k = destek.kaynaklar, y = destek.yoksunluk;
  const tum = y.genel.concat(y.belirtiler);
  return '<section class="card" aria-labelledby="h-yoksunluk">' +
    '<div class="card-head"><h2 id="h-yoksunluk">Yoksunluk belirtileri</h2></div>' +
    y.genel.map((m) => '<p class="yk-genel">' + esc(m.metin) + atif(m, k) + "</p>").join("") +
    '<dl class="belirtiler">' + y.belirtiler.map((m) =>
      "<div><dt>" + esc(m.ad) + "</dt><dd>" + esc(m.metin) + atif(m, k) + "</dd></div>").join("") + "</dl>" +
    '<p class="hint">Belirtiler ağır gelirse ALO 171\'i arayabilir ya da bir sigara bırakma polikliniğinden randevu alabilirsin.</p>' +
    kaynakSatiri(tum, k) + alintilar(tum, k) +
    "</section>";
}

function kaynaklarHTML() {
  const gorulen = new Set(), satirlar = [];
  for (const dosya of [saglik, destek]) {
    for (const x of Object.values(dosya.kaynaklar)) {
      if (gorulen.has(x.url)) continue;
      gorulen.add(x.url);
      satirlar.push("<li>" + '<a class="kaynak-link" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.ad) + "</a>" +
        "<small>" + (x.yayin ? "Yayın/gözden geçirme: " + tarih(x.yayin) + " · " : "Sayfada tarih yok · ") + "erişim: " + tarih(x.erisim) + "</small></li>");
    }
  }
  const son = saglik.guncelleme > destek.guncelleme ? saglik.guncelleme : destek.guncelleme;
  return '<section class="card kaynaklar" aria-labelledby="h-kaynaklar">' +
    '<div class="card-head"><h2 id="h-kaynaklar">Kaynaklar</h2></div>' +
    "<ul>" + satirlar.join("") + "</ul>" +
    '<p class="hint">Bilgilerin son kontrolü: ' + tarih(son) + ". Bağlantılar internet gerektirir.</p>" +
    "</section>";
}

/** Geçen süreyi ve her maddenin durumunu günceller (sayfa yeniden kurulmaz). */
function durumGuncelle() {
  const son = sonKayit();
  const gecenMs = son ? Date.now() - son.t : null;
  const g = $("#zc-gecen");
  if (!g) return;
  g.textContent = son ? sureMetni(gecenMs) : "Kayıt yok";
  $("#zc-son").textContent = son ? "Son kayıt " + tarih(son.gun) + " " + hhmm(son.t) : "Sayaca kayıt girince süre buradan izlenir.";
  document.querySelectorAll(".zc[data-dk]").forEach((li) => {
    const esik = parseInt(li.dataset.dk, 10) * 60000;
    const gecti = son != null && gecenMs >= esik;
    li.classList.toggle("gecti", gecti);
    li.querySelector(".zc-durum").textContent = son == null ? "" : (gecti ? "✓ Geçti" : sureMetni(esik - gecenMs) + " kaldı");
  });
}

export function destekCiz() {
  const kutu = $("#destek-icerik");
  if (!kutu) return;
  if (!saglik || !destek) {
    if (hata) kutu.innerHTML = '<div class="not"><p>Bilgiler yüklenemedi. İnternete bağlanıp sayfayı yenilemeyi dene.</p></div>';
    return;
  }
  if (!kutu.querySelector(".zc-kart")) kutu.innerHTML = zamanHTML() + hatlarHTML() + yoksunlukHTML() + kaynaklarHTML();
  if (D.hazir) durumGuncelle();
}

export function destekKur() {
  Promise.all([veriYukle("saglik"), veriYukle("destek")]).then(([s, d]) => {
    saglik = s; destek = d; hata = false; destekCiz();
  }, () => { hata = true; destekCiz(); });
}
