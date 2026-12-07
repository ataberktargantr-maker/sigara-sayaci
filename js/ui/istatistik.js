// İstatistik sayfası: seriler, haftalık ve aylık ortalama, dönem özeti, saat dağılımı, "neden" etiketleri.

import { D, bugun, etkin, limitOf } from "../durum.js";
import { seriler, haftalik, aylik, saatDagilimi, etiketDagilimi, donemOzeti } from "../core/istatistik.js";
import { ETIKET_AD } from "../core/etiketler.js";
import { pad } from "../core/limit.js";
import { $, nf1, kisaTarih } from "./ortak.js";
import { sutunGrafik, yatayCubuklar, tablo, grafikEtkilesimi } from "./grafik.js";

const DONEMLER = [7, 30, 90];
let donem = 30;

const AY_KISA = ["Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara"];
const AY_UZUN = ["Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran", "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık"];
const ayNo = (gun) => parseInt(gun.slice(5, 7), 10) - 1;
const ort = (v) => (v == null ? "–" : nf1.format(v));

function baglam() {
  const m = etkin();
  const istekGunleri = new Set(D.istekler.map((e) => e.gun));
  const ilk = [D.kayitlar.length ? D.kayitlar[0].gun : null, D.istekler.length ? D.istekler[0].gun : null]
    .filter(Boolean).sort()[0] || null;
  return { gunler: D.gunler, istekler: D.istekler, istekGunleri, bugun: bugun(), ilkGun: ilk, limitGun: (g) => limitOf(m, g) };
}

function karo(ad, deger, birim, not) {
  return '<div class="karo"><span class="karo-ad">' + ad + '</span><span class="karo-deger">' + deger +
    (birim ? "<small>" + birim + "</small>" : "") + "</span>" + (not ? '<span class="karo-not">' + not + "</span>" : "") + "</div>";
}

function donemKarti(baslik, altBaslik, dilimler, ad, etiket, okumaAdi) {
  const son = dilimler.length - 1;
  const sutunlar = dilimler.map((d, i) => ({
    deger: d.ort,
    sinir: d.ort == null ? null : d.limitOrt,
    eksen: etiket(d, i),
    okuma: okumaAdi(d, i) + " · " + (d.ort == null ? "kayıt yok" : "<b>" + ort(d.ort) + "</b> sigara/gün · toplam " + d.toplam)
  }));
  return '<section class="card" aria-labelledby="h-' + ad + '">' +
    '<div class="card-head"><h2 id="h-' + ad + '">' + baslik + '</h2><span class="hint">' + altBaslik + "</span></div>" +
    sutunGrafik({ anahtar: ad, ad: baslik + ", " + altBaslik, sutunlar, secili: son, sinirAdi: "Ortalama limit" }) +
    tablo(baslik + " (sigara/gün)", ["Dönem", "Ort./gün", "Toplam", "Ort. limit"],
      dilimler.map((d, i) => [okumaAdi(d, i), ort(d.ort), d.ort == null ? "–" : String(d.toplam), ort(d.limitOrt)])) +
    "</section>";
}

function istatistikHTML() {
  if (!D.kayitlar.length && !D.istekler.length) {
    return '<div class="not"><p><b>Henüz kayıt yok.</b> İstatistikler ilk kayıttan sonra burada oluşur: haftalık ve aylık ortalama, ' +
      "hangi saatlerde içtiğin, en sık nedenler ve limit içinde geçen günler.</p></div>";
  }
  const c = baglam();
  const sr = seriler(c);

  const haftalar = haftalik(8, c);
  const haftaKarti = donemKarti("Haftalık", "son 8 hafta · sigara/gün", haftalar, "hafta",
    (d, i) => (i === haftalar.length - 1 ? "Bu hf" : d.bas.slice(8, 10).replace(/^0/, "") + "." + d.bas.slice(5, 7)),
    (d, i) => (i === haftalar.length - 1 ? "Bu hafta" : kisaTarih(d.bas) + " – " + kisaTarih(d.son)));
  const aylar = aylik(6, c);
  const ayKarti = donemKarti("Aylık", "son 6 ay · sigara/gün", aylar, "ay",
    (d, i) => (i === aylar.length - 1 ? "Bu ay" : AY_KISA[ayNo(d.bas)]),
    (d, i) => (i === aylar.length - 1 ? "Bu ay" : AY_UZUN[ayNo(d.bas)] + " " + d.bas.slice(0, 4)));

  const oz = donemOzeti(donem, c);
  const saatler = saatDagilimi(D.kayitlar, oz.bas, oz.son);
  let tepe = 0;
  saatler.forEach((n, h) => { if (n > saatler[tepe]) tepe = h; });
  const saatAraligi = (h) => pad(h) + ":00–" + pad(h) + ":59";
  const saatKarti = '<section class="card" aria-labelledby="h-saat">' +
    '<div class="card-head"><h2 id="h-saat">Saatlere göre</h2><span class="hint">son ' + donem + " gün · sigara</span></div>" +
    (oz.toplam
      ? sutunGrafik({
          anahtar: "saat-" + oz.bas,
          ad: "Saatlere göre sigara sayısı, son " + donem + " gün",
          sutunlar: saatler.map((n, h) => ({ deger: n, sinir: null, eksen: h % 6 === 0 ? pad(h) : "", okuma: saatAraligi(h) + " · <b>" + n + "</b> sigara" + (h === tepe ? " · en sık" : "") })),
          secili: tepe
        }) +
        tablo("Saatlere göre sigara sayısı", ["Saat", "Sigara"], saatler.map((n, h) => [saatAraligi(h), String(n)]))
      : '<p class="hint">Bu dönemde sigara kaydı yok.</p>') +
    "</section>";

  const et = etiketDagilimi(D.kayitlar, oz.bas, oz.son);
  const etiketKarti = '<section class="card" aria-labelledby="h-etiket">' +
    '<div class="card-head"><h2 id="h-etiket">Neden içtin?</h2><span class="hint">son ' + donem + " gün</span></div>" +
    (et.liste.length
      ? yatayCubuklar(et.liste.map((x) => ({ ad: ETIKET_AD[x.k], n: x.n }))) +
        '<p class="hint">' + (et.etiketsiz ? et.etiketsiz + " sigarada neden seçilmedi." : "Her sigarada neden seçildi.") + "</p>" +
        tablo("Nedenlere göre sigara sayısı", ["Neden", "Sigara", "Pay"],
          et.liste.map((x) => [ETIKET_AD[x.k], String(x.n), "%" + Math.round(x.n / et.toplam * 100)]).concat(et.etiketsiz ? [["Seçilmedi", String(et.etiketsiz), "%" + Math.round(et.etiketsiz / et.toplam * 100)]] : []))
      : '<p class="hint">Bu dönemde neden seçilmiş sigara yok. Sayaçta + düğmesinden sonra çıkan "Neden içtin?" sorusuna dokunursan burada görünür.</p>') +
    "</section>";

  const secenekler = DONEMLER.map((n) =>
    '<label class="seg-opt"><input type="radio" name="ist-donem" value="' + n + '"' + (n === donem ? " checked" : "") + "><span>" + n + " gün</span></label>").join("");

  return "" +
    '<div class="karolar">' +
      karo("Limit içinde seri", sr.simdiki, "gün", "dün dahil, bitmiş günler") +
      karo("En uzun seri", sr.enUzun, "gün", "kayıt olmayan günler sayılmaz") +
    "</div>" +
    haftaKarti + ayKarti +
    '<fieldset class="fs donem"><legend class="sec-h">Dönem · aşağıdaki her şey</legend><div class="seg seg3">' + secenekler + "</div></fieldset>" +
    '<div class="karolar uc">' +
      karo("Günlük ort.", ort(oz.ort), "sigara") +
      karo("Limit içinde", oz.icinde + "/" + oz.kayitliBitmis, "gün") +
      karo("İçmedim", oz.istek, "kez") +
    "</div>" +
    saatKarti + etiketKarti;
}

let sonImza = null;

/** Veri, gün ya da dönem değişmediyse yeniden çizmez (açık tablo ve seçili sütun korunur). */
export function istatistikCiz() {
  const kutu = $("#istatistik-icerik");
  if (!kutu || !D.hazir) return;
  const sonK = D.kayitlar[D.kayitlar.length - 1], sonI = D.istekler[D.istekler.length - 1];
  const imza = [donem, bugun(), D.kayitlar.length, sonK && sonK.id, sonK && sonK.g, D.istekler.length, sonI && sonI.id,
    D.kayitlar.filter((e) => e.g).length, JSON.stringify([D.cfg.active, D.cfg.plan, D.cfg.brands.map((b) => b.limit)])].join("|");
  if (imza === sonImza && kutu.firstChild) return;
  sonImza = imza;
  const a = document.activeElement;
  const odak = a && kutu.contains(a) && a.name === "ist-donem" ? a.value : null;
  kutu.innerHTML = istatistikHTML();
  if (odak) { const f = kutu.querySelector('input[name="ist-donem"][value="' + odak + '"]'); if (f) f.focus(); }
}

export function istatistikKur() {
  const kutu = $("#istatistik-icerik");
  grafikEtkilesimi(kutu);
  kutu.addEventListener("change", (ev) => {
    if (ev.target.name !== "ist-donem") return;
    donem = parseInt(ev.target.value, 10) || 30;
    istatistikCiz();
  });
}
