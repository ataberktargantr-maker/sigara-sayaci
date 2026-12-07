// "Telefona kur" yardımı: Android'de tarayıcının kurulum olayını yakalar, iPhone'da adımları öne çıkarır.

import { $, toast } from "./ortak.js";

const BANT_ANAHTAR = "sigara-sayaci-kur-bandi";
let kurulumOlayi = null;

export function kuruluMu() {
  return (window.matchMedia && window.matchMedia("(display-mode: standalone)").matches) || window.navigator.standalone === true;
}

export function platform() {
  const ua = navigator.userAgent || "";
  if (/iPad|iPhone|iPod/.test(ua) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)) return "ios";
  if (/Android/i.test(ua)) return "android";
  return "diger";
}

function bantKapaliMi() {
  try { return localStorage.getItem(BANT_ANAHTAR) === "kapali"; } catch (e) { return false; }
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
      try { localStorage.setItem(BANT_ANAHTAR, "kapali"); } catch (e) {}
      ciz();
    }
  });
  ciz();
}
