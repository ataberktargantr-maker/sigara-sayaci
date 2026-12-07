// Küçük, bağımlılıksız grafikler: sütun grafiği ve sıralı yatay çubuklar.
// Tek seri: renk yalnızca vurguyu taşır (seçili sütun koyu, diğerleri gri). Değerler metin renginde yazılır.
// Etkileşim: grafiğin tamamı dokunma alanıdır; parmağı ya da imleci gezdirmek en yakın sütunu seçer,
// klavyede ← → ile gezilir. Seçilen sütunun değeri grafiğin üstündeki satırda yazar; her grafiğin
// altında aynı verilerin tablosu vardır (dokunmadan da okunabilsin diye).

import { esc, nf1 } from "./ortak.js";
import { eksenAdimi } from "../core/istatistik.js";

// Yeniden çizimde seçili sütun korunsun: anahtar -> sütun sırası
const secimler = new Map();

/**
 * anahtar: grafiğin kimliği (seçim yeniden çizimde korunur)
 * sutunlar: [{deger: sayı|null, sinir: sayı|null, eksen: kısa etiket ("" = yazma), okuma: seçilince yazılacak metin (HTML)}]
 * secili: başta seçili sütun
 */
export function sutunGrafik({ anahtar, ad, aciklama, sutunlar, secili, sinirAdi }) {
  const onceki = secimler.get(anahtar);
  if (onceki != null && onceki < sutunlar.length) secili = onceki;
  let max = 0;
  for (const s of sutunlar) max = Math.max(max, s.deger || 0, s.sinir || 0);
  const adim = eksenAdimi(max);
  const tepe = Math.max(adim, Math.ceil(max / adim) * adim);
  const yuzde = (v) => (v / tepe * 100).toFixed(2) + "%";
  let cizgiler = "";
  for (let v = adim; v <= tepe + 1e-9; v += adim) {
    cizgiler += '<span class="sg-cizgi" style="bottom:' + yuzde(v) + '"><i>' + nf1.format(v) + "</i></span>";
  }
  const kolonlar = sutunlar.map((s, i) =>
    '<div class="sg-sutun' + (i === secili ? " secili" : "") + '" data-okuma="' + esc(s.okuma) + '">' +
      (s.deger ? '<span class="sg-cubuk" style="height:' + yuzde(s.deger) + '"></span>' : "") +
      (s.sinir ? '<span class="sg-sinir" style="bottom:' + yuzde(s.sinir) + '"></span>' : "") +
    "</div>").join("");
  const eksen = sutunlar.map((s, i) => '<span' + (i === secili ? ' class="secili"' : "") + ">" + esc(s.eksen) + "</span>").join("");
  return "" +
    '<div class="sg" data-anahtar="' + esc(anahtar) + '" tabindex="0" role="group" aria-label="' + esc(ad) + '. Sütunlar arasında sol ve sağ oklarla gezinebilirsin." data-secili="' + secili + '" style="--n:' + sutunlar.length + '">' +
      '<p class="sg-okuma" aria-live="polite">' + sutunlar[secili].okuma + "</p>" +
      '<div class="sg-alan" aria-hidden="true">' + cizgiler + '<div class="sg-sutunlar">' + kolonlar + "</div></div>" +
      '<div class="sg-eksen" aria-hidden="true">' + eksen + "</div>" +
      (sinirAdi ? '<p class="sg-not" aria-hidden="true"><i class="sg-sinir-ornek"></i>' + esc(sinirAdi) + "</p>" : "") +
      (aciklama ? '<p class="sg-not">' + esc(aciklama) + "</p>" : "") +
    "</div>";
}

/** Sıralı yatay çubuklar: [{ad, n}] çoktan aza; uçta tek sayı. */
export function yatayCubuklar(satirlar) {
  const max = Math.max(1, ...satirlar.map((s) => s.n));
  return '<ul class="yc">' + satirlar.map((s) =>
    '<li><span class="yc-ad">' + esc(s.ad) + '</span><span class="yc-iz"><span class="yc-cubuk" style="width:' + (s.n / max * 100).toFixed(2) + '%"></span></span>' +
    '<b class="yc-n">' + s.n + "</b></li>").join("") + "</ul>";
}

/** Tablo görünümü (açılır). basliklar: [..], satirlar: [[..]] */
export function tablo(ozet, basliklar, satirlar) {
  return '<details class="tablo"><summary>Tablo olarak göster</summary><div class="tablo-kap"><table>' +
    "<caption>" + esc(ozet) + "</caption>" +
    "<thead><tr>" + basliklar.map((b, i) => '<th scope="col"' + (i ? ' class="sayi"' : "") + ">" + esc(b) + "</th>").join("") + "</tr></thead>" +
    "<tbody>" + satirlar.map((r) => "<tr>" + r.map((h, i) => (i ? '<td class="sayi">' : '<th scope="row">') + esc(h) + (i ? "</td>" : "</th>")).join("") + "</tr>").join("") + "</tbody>" +
    "</table></div></details>";
}

// ---------- etkileşim ----------
function sec(g, i) {
  const kolonlar = g.querySelectorAll(".sg-sutun");
  if (!kolonlar.length) return;
  i = Math.max(0, Math.min(kolonlar.length - 1, i));
  if (String(i) === g.dataset.secili) return;
  g.dataset.secili = i;
  secimler.set(g.dataset.anahtar, i);
  kolonlar.forEach((k, j) => k.classList.toggle("secili", j === i));
  g.querySelectorAll(".sg-eksen span").forEach((k, j) => k.classList.toggle("secili", j === i));
  g.querySelector(".sg-okuma").innerHTML = kolonlar[i].dataset.okuma;
}

function noktadan(g, x) {
  const alan = g.querySelector(".sg-sutunlar").getBoundingClientRect();
  const n = g.querySelectorAll(".sg-sutun").length;
  sec(g, Math.floor((x - alan.left) / (alan.width / n)));
}

/** Bir kapsayıcıdaki tüm sütun grafiklerine dokunma, imleç ve klavye desteği ekler (bir kez çağrılır). */
export function grafikEtkilesimi(kok) {
  let basili = null;
  kok.addEventListener("pointerdown", (ev) => {
    const g = ev.target.closest(".sg");
    if (!g || !ev.target.closest(".sg-alan")) return;
    basili = g;
    noktadan(g, ev.clientX);
  });
  kok.addEventListener("pointermove", (ev) => {
    const g = ev.target.closest(".sg");
    if (!g) return;
    if (basili === g || (ev.pointerType === "mouse" && ev.target.closest(".sg-alan"))) noktadan(g, ev.clientX);
  });
  const birak = () => { basili = null; };
  kok.addEventListener("pointerup", birak);
  kok.addEventListener("pointercancel", birak);
  kok.addEventListener("keydown", (ev) => {
    const g = ev.target.closest(".sg");
    if (!g || ev.target !== g) return;
    const i = parseInt(g.dataset.secili, 10), n = g.querySelectorAll(".sg-sutun").length;
    const yeni = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: n - 1 }[ev.key];
    if (yeni == null) return;
    ev.preventDefault();
    sec(g, yeni);
  });
}
