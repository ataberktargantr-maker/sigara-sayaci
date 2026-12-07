// Destek sayfası: son sigaradan bu yana geçen süreye göre sağlık zaman çizelgesi (kaynaklı).

import { D, sonKayit } from "../durum.js";
import { veriYukle } from "../veri.js";
import { $, esc, hhmm } from "./ortak.js";

let saglik = null;      // data/saglik.json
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

function kaynakLinki(k) {
  return '<a class="kaynak-link" href="' + esc(k.url) + '" target="_blank" rel="noopener">' + esc(k.kisa) + "</a>";
}

function zamanHTML() {
  const k = saglik.kaynaklar;
  const maddeler = saglik.zaman.map((z) => {
    const kaynaklar = z.kaynak.map((x) => k[x.id]);
    if (z.dogrulanamadi) {
      // Kaynağı olmayan süre: bilgi verilmez, ilerleme de işaretlenmez.
      return '<li class="zc dogrulanamadi"><div class="zc-ust"><b class="zc-sure">' + esc(z.sure) + "</b></div>" +
        '<p class="zc-metin"><b>Doğrulanamadı.</b> ' + esc(z.metin.replace(/^Doğrulanamadı\.\s*/, "")) + "</p></li>";
    }
    return '<li class="zc" data-dk="' + z.dk + '">' +
      '<div class="zc-ust"><b class="zc-sure">' + esc(z.sure) + '</b><span class="zc-durum"></span></div>' +
      '<p class="zc-metin">' + esc(z.metin) + "</p>" +
      ('<div class="zc-kaynak"><span>Kaynak:</span>' + kaynaklar.map(kaynakLinki).join("") + "</div>" +
          '<details class="alinti"><summary>Kaynakta ne yazıyor?</summary>' +
            z.kaynak.map((x) => '<blockquote lang="' + (x.id.indexOf("who") === 0 ? "en" : "tr") + '"><p>' + esc(x.alinti) + "</p><cite>" + esc(k[x.id].kisa) + "</cite></blockquote>").join("") +
          "</details>") +
    "</li>";
  }).join("");
  const kaynakListesi = Object.keys(k).map((id) => {
    const x = k[id];
    return "<li>" + '<a class="kaynak-link" href="' + esc(x.url) + '" target="_blank" rel="noopener">' + esc(x.ad) + "</a>" +
      "<small>Yayın: " + tarih(x.yayin) + " · erişim: " + tarih(x.erisim) + "</small></li>";
  }).join("");
  return "" +
    '<section class="card zc-kart" aria-labelledby="h-zaman">' +
      '<div class="card-head"><h2 id="h-zaman">Sağlık zaman çizelgesi</h2></div>' +
      '<div class="zc-gecen"><span>Son sigaradan bu yana</span><b id="zc-gecen">–</b><small id="zc-son"></small></div>' +
      '<p class="hint">Süreler sigarayı tamamen bıraktıktan sonrasını anlatır; burada son kaydından bu yana geçen süreye göre işaretlenir. ' +
        "Genel bilgidir, kişiden kişiye değişir ve tıbbi tavsiye yerine geçmez.</p>" +
      '<ol class="zc-liste">' + maddeler + "</ol>" +
      '<div class="kaynaklar"><h3 class="sec-h">Kaynaklar</h3><ul>' + kaynakListesi + "</ul>" +
        '<p class="hint">' + esc(saglik.dogrulanamayan_not) + " Bilgilerin son kontrolü: " + tarih(saglik.guncelleme) + ".</p></div>" +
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
  if (!saglik) {
    if (hata) kutu.innerHTML = '<div class="not"><p>Bilgiler yüklenemedi. İnternete bağlanıp sayfayı yenilemeyi dene.</p></div>';
    return;
  }
  if (!kutu.firstChild || !kutu.querySelector(".zc-kart")) kutu.innerHTML = zamanHTML();
  if (D.hazir) durumGuncelle();
}

export function destekKur() {
  veriYukle("saglik").then((v) => { saglik = v; hata = false; destekCiz(); }, () => { hata = true; destekCiz(); });
}
