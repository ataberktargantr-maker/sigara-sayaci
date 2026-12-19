// Başlatma, sayfa geçişleri, tema, güncelleme bildirimi ve durum satırı.

import * as depo from "./store.js";
import { D, dinle, yukle } from "./durum.js";
import { $, toast, toastHemenGizle, modalKapat, modal } from "./ui/ortak.js";
import { ANAHTAR, lsYaz } from "./core/anahtarlar.js";
import { sayacCiz, sayacKur, bayraklariYaz, kisayolCalistir } from "./ui/sayac.js";
import { ayarlarCiz, ayarlarKur, kaliciYenile } from "./ui/ayarlar.js";
import { kurulumKur } from "./ui/kurulum.js";
import { istatistikCiz, istatistikKur } from "./ui/istatistik.js";
import { destekCiz, destekKur } from "./ui/destek.js";
import { gecmisKur } from "./ui/gecmis.js";
import { rehberCiz, rehberKur, rehberBaslik } from "./ui/rehber.js";
import { swKaydet } from "./guncelleme.js";

// sayfa -> [başlık, alt menüde hangi sekme seçili görünsün]
const SAYFALAR = {
  sayac: ["Sigara Sayacı", "sayac"],
  istatistik: ["İstatistik", "istatistik"],
  destek: ["Destek", "destek"],
  rehber: ["Rehber", "rehber"],
  ayarlar: ["Ayarlar", "ayarlar"],
  kurulum: ["Telefona kur", "ayarlar"]
};
let sayfa = null;
let alt = "";        // Rehber'in alt sayfası: sigaralar, zararli, cakmaklar
// Ana ekran kısayolları (#/ekle, #/istek): kayıtlar yüklenince bir kez çalışır.
const KISAYOLLAR = ["ekle", "istek"];
let bekleyenKisayol = null;

const TEMA_RENK = { acik: "#E9EBE7", koyu: "#121311" };

function temaUygula() {
  const t = D.cfg.tema, kok = document.documentElement;
  if (t === "acik") kok.dataset.theme = "light";
  else if (t === "koyu") kok.dataset.theme = "dark";
  else delete kok.dataset.theme;
  lsYaz(ANAHTAR.TEMA, t);
  document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
    const sistem = m.media && m.media.indexOf("dark") >= 0 ? TEMA_RENK.koyu : TEMA_RENK.acik;
    m.setAttribute("content", t === "sistem" ? sistem : TEMA_RENK[t]);
  });
}

function durumCiz() {
  let st;
  if (!D.hazir) st = "Kayıtlar yükleniyor…";
  else if (D.kayitHatasi) st = D.kayitHatasi;
  else if (D.mod === "bellek") st = "Bu tarayıcı kayıt tutmuyor; uygulama kapanınca sayaç sıfırlanır.";
  else st = "Kayıtların yalnızca bu cihazda tutuluyor; internet gerekmez.";
  $("#status").textContent = st;
}

function ciz() {
  sayacCiz();
  if (sayfa === "ayarlar") ayarlarCiz();
  if (sayfa === "istatistik") istatistikCiz();
  if (sayfa === "destek") destekCiz();
  if (sayfa === "rehber") rehberCiz(alt);
  durumCiz();
}

function kisayolDene() {
  if (!bekleyenKisayol || !D.hazir) return;
  const tur = bekleyenKisayol;
  bekleyenKisayol = null;
  kisayolCalistir(tur);
}

function rota() {
  let parca = (location.hash || "").replace(/^#\/?/, "").split("/");
  if (KISAYOLLAR.includes(parca[0])) {
    // Adres sayaca döner: yenileyince ya da geri gelince kayıt bir daha eklenmez.
    bekleyenKisayol = parca[0];
    history.replaceState(null, "", "#/sayac");
    parca = ["sayac"];
  }
  const yeni = SAYFALAR[parca[0]] ? parca[0] : "sayac";
  const yeniAlt = yeni === "rehber" ? (parca[1] || "") : "";
  if (modal.gorunum && sayfa !== null && yeni !== sayfa) modalKapat();
  // Bildirim ait olduğu sayfada kalır: sayaçtaki "Geri al" Ayarlar'ın üstünü örtmesin.
  if (sayfa !== null && yeni !== sayfa) toastHemenGizle();
  document.querySelectorAll("[data-sayfa]").forEach((s) => { s.hidden = s.dataset.sayfa !== yeni; });
  const sekme = SAYFALAR[yeni][1];
  document.querySelectorAll(".altmenu a").forEach((a) => {
    if (a.dataset.sekme === sekme) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
  });
  const altAd = yeni === "rehber" ? rehberBaslik(yeniAlt) : null;
  document.title = yeni === "sayac" ? "Sigara Sayacı" : (altAd ? altAd + " · " : "") + SAYFALAR[yeni][0] + " · Sigara Sayacı";
  const ilk = sayfa === null;
  const degisti = yeni !== sayfa || yeniAlt !== alt;
  sayfa = yeni;
  alt = yeniAlt;
  ciz();
  if (yeni === "ayarlar" && D.hazir) kaliciYenile();
  // #/ayarlar/yedek: yedek hatırlatmasından gelince doğrudan Yedek bölümü açılır.
  const bolum = yeni === "ayarlar" && parca[1] === "yedek" ? document.getElementById("yedek-bolum") : null;
  if (bolum) {
    bolum.scrollIntoView({ block: "start" });
    const b = bolum.querySelector('[data-act="yedek-json"]');
    if (b) b.focus({ preventScroll: true });
  } else if (degisti && !ilk) {
    window.scrollTo(0, 0);
    const bas = document.querySelector('[data-sayfa="' + yeni + '"] h1');
    if (bas) bas.focus({ preventScroll: true });
  }
  kisayolDene();
}

function guncellemeGoster(uygula) {
  const bar = $("#guncelleme"), btn = $("#guncelleme-btn");
  bar.hidden = false;
  btn.disabled = false;
  btn.textContent = "Yenile";
  btn.onclick = () => {
    btn.disabled = true;
    btn.textContent = "Yenileniyor…";
    uygula();
  };
}

function hataMesaji(e) {
  if (e && e.name === "QuotaExceededError") return "Telefonda yer kalmadı; son değişiklik kaydedilemedi.";
  return "Son değişiklik kaydedilemedi. Uygulamayı kapatıp açmayı dene.";
}

async function basla() {
  kurulumKur();
  sayacKur();
  ayarlarKur();
  istatistikKur();
  destekKur();
  rehberKur();
  gecmisKur();
  dinle(() => { temaUygula(); bayraklariYaz(); ciz(); });
  window.addEventListener("hashchange", rota);
  rota();

  $("#modal").addEventListener("click", function (ev) { if (ev.target === this) modalKapat(); });
  document.addEventListener("keydown", (ev) => {
    if (ev.key === "Escape" && !$("#modal").hidden) modalKapat();
  });

  depo.hataDinle((e) => {
    D.kayitHatasi = hataMesaji(e);
    toast(D.kayitHatasi, "bad");
    durumCiz();
  });

  const anlik = await depo.ac();
  yukle(anlik, depo.modu());
  temaUygula();
  bayraklariYaz();
  ciz();
  const tasinan = depo.tasinanSayisi();
  if (tasinan) toast(tasinan + " eski kayıt bu uygulamaya taşındı", "info");
  kisayolDene();

  setInterval(ciz, 30000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden) ciz(); });

  swKaydet({ hazir: guncellemeGoster, oncesi: () => depo.bosalt() });
}

basla();
