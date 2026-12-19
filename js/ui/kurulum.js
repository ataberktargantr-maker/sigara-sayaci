// "Telefona kur" yardımı: Android'de tarayıcının kurulum olayını yakalar, iPhone'da adımları öne çıkarır.

import { $, toast } from "./ortak.js";
import { ANAHTAR, lsOku, lsYaz } from "../core/anahtarlar.js";

let kurulumOlayi = null;

export function kuruluMu() {
  return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
}

/** "ios" (iPhone, iPad), "android" ya da "diger". */
export function platform() {
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "diger";
}

function bantKapaliMi() {
  return lsOku(ANAHTAR.KUR_BANDI) === "kapali";
}

function ciz() {
  const kurulu = kuruluMu();
  const p = platform();
  const bant = $("#kur-bandi");
  const bantYok = kurulu || bantKapaliMi();
  if (bant) bant.hidden = bantYok;
  document.documentElement.classList.toggle("bant-yok", bantYok);
  document.querySelectorAll("[data-kur-simdi]").forEach((b) => { b.hidden = !kurulumOlayi || kurulu; });
  const durum = $("#kur-durum");
  if (durum) durum.hidden = !kurulu;
  const android = $("#kur-android"), ios = $("#kur-ios"), kap = $("#kur-adimlar");
  if (android && ios && kap) {
    if (p === "ios" && kap.firstElementChild !== ios) kap.insertBefore(ios, android);
    android.classList.toggle("bu-cihaz", p === "android");
    ios.classList.toggle("bu-cihaz", p === "ios");
  }
}

async function simdiKur() {
  if (!kurulumOlayi) return;
  const olay = kurulumOlayi;
  kurulumOlayi = null;
  try {
    await olay.prompt();
    const sonuc = await olay.userChoice;
    if (sonuc && sonuc.outcome === "dismissed") toast("Kurulum iptal edildi. İstersen tarayıcı menüsünden de kurabilirsin.", "info");
  } catch (e) {}
  ciz();
}

export function kurulumKur() {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    kurulumOlayi = e;
    ciz();
  });
  window.addEventListener("appinstalled", () => {
    kurulumOlayi = null;
    toast("Uygulama telefona kuruldu", "info");
    ciz();
  });
  document.addEventListener("click", (ev) => {
    if (ev.target.closest("[data-kur-simdi]")) { simdiKur(); return; }
    if (ev.target.closest("[data-kur-bant-kapat]")) {
      lsYaz(ANAHTAR.KUR_BANDI, "kapali");
      ciz();
    }
  });
  ciz();
}
