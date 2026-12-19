// Destek sayfası: son sigaradan bu yana geçen süreye göre sağlık zaman çizelgesi, bırakma desteği
// (ALO 171, poliklinikler) ve yoksunluk belirtileri. Bilgiler data/saglik.json ve data/destek.json'dan gelir.

import { D, sonKayit } from "../durum.js";
import { veriYukle } from "../veri.js";
import { $, esc, hhmm, tarih, sure } from "./ortak.js";
import { atif, alintilar, kaynakSatiri, kaynakListesi } from "./kaynak.js";

let saglik = null;      // data/saglik.json
let destek = null;      // data/destek.json
let hata = false;

function zamanHTML() {
  const k = saglik.kaynaklar;
  // Kaynağı bulunamayan süreler (8 saat, 48 saat) çizelgede yer kaplamaz; yalnızca alttaki notta adı geçer.
  const dogrulanamayan = saglik.zaman.filter((z) => z.dogrulanamadi).map((z) => z.sure);
  const maddeler = saglik.zaman.filter((z) => !z.dogrulanamadi).map((z) => {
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
      '<p class="hint">' + (dogrulanamayan.length
        ? esc(dogrulanamayan.join(" ve ")) + " için WHO ve Sağlık Bakanlığı kaynaklarında ayrı bir bilgi bulunamadı; bu yüzden çizelgede yoklar. "
        : "") + esc(saglik.dogrulanamayan_not) + "</p>" +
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

/** Geçen süreyi ve her maddenin durumunu günceller (sayfa yeniden kurulmaz). */
function durumGuncelle() {
  const son = sonKayit();
  const gecenMs = son ? Date.now() - son.t : null;
  const g = $("#zc-gecen");
  if (!g) return;
  g.textContent = son ? sure(gecenMs) : "Kayıt yok";
  $("#zc-son").textContent = son ? "Son kayıt " + tarih(son.gun) + " " + hhmm(son.t) : "Sayaca kayıt girince süre buradan izlenir.";
  document.querySelectorAll(".zc[data-dk]").forEach((li) => {
    const esik = parseInt(li.dataset.dk, 10) * 60000;
    const gecti = son != null && gecenMs >= esik;
    li.classList.toggle("gecti", gecti);
    li.querySelector(".zc-durum").textContent = son == null ? "" : (gecti ? "✓ Geçti" : sure(esik - gecenMs) + " kaldı");
  });
}

export function destekCiz() {
  const kutu = $("#destek-icerik");
  if (!kutu) return;
  if (!saglik || !destek) {
    if (hata) kutu.innerHTML = '<div class="not"><p>Bilgiler yüklenemedi. İnternete bağlanıp sayfayı yenilemeyi dene.</p></div>';
    return;
  }
  if (!kutu.querySelector(".zc-kart")) kutu.innerHTML = zamanHTML() + hatlarHTML() + yoksunlukHTML() + kaynakListesi([saglik, destek], "h-kaynaklar");
  if (D.hazir) durumGuncelle();
}

export function destekKur() {
  Promise.all([veriYukle("saglik"), veriYukle("destek")]).then(([s, d]) => {
    saglik = s; destek = d; hata = false; destekCiz();
  }, () => { hata = true; destekCiz(); });
}
