// Arayüzde ortak yardımcılar: seçici, kaçış, saat, tarih ve süre biçimi, bildirim (toast), pencere (modal), ses.

import { pad, tarihNoktali } from "../core/limit.js";

export function $(s, kok = document) { return kok.querySelector(s); }

export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
}

export function hhmm(ts) { const d = new Date(ts); return pad(d.getHours()) + ":" + pad(d.getMinutes()); }

/**
 * Süreyi okunur yazar: 45 dk, 3 sa 20 dk, 5 gün, 4 ay, 2 yıl.
 * yukari: dakikayı yukarı yuvarlar (kalan süre için: 61 sn → "2 dk"); yoksa aşağı (geçen süre için).
 */
export function sure(ms, yukari) {
  const dk = Math.max(0, yukari ? Math.ceil(ms / 60000) : Math.floor(ms / 60000));
  if (dk < 60) return dk + " dk";
  const sa = Math.floor(dk / 60);
  if (sa < 48) return sa + " sa" + (dk % 60 ? " " + (dk % 60) + " dk" : "");
  const gun = Math.floor(sa / 24);
  if (gun < 60) return gun + " gün";
  if (gun < 730) return Math.floor(gun / 30) + " ay";
  return Math.floor(gun / 365) + " yıl";
}

/** Gün anahtarından tarih: "2026-12-10" → "10.12.2026". */
export const tarih = tarihNoktali;

export const nf1 = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
const tl0 = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY", minimumFractionDigits: 0, maximumFractionDigits: 0 });
const tl2 = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
/** Para: toplamlar tam lira, küçük tutarlar (sigara başı) kuruşlu. */
export function tl(v, kurus) { return (kurus ? tl2 : tl0).format(v || 0); }
/** Sayıyı forma yazarken: 105.5 → "105,50", 100 → "100". */
export function fiyatMetni(v) { return v == null ? "" : (Number.isInteger(v) ? String(v) : v.toFixed(2).replace(".", ",")); }
export const tarihBicim = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "long", weekday: "long" });
const kisaBicim = new Intl.DateTimeFormat("tr-TR", { day: "numeric", month: "short" });
/** Gün anahtarından kısa tarih: "2026-12-14" → "14 Ara" */
export function kisaTarih(gun) { const p = gun.split("-").map(Number); return kisaBicim.format(new Date(p[0], p[1] - 1, p[2], 12)); }
export const GUN_KISA = ["Paz", "Pzt", "Sal", "Çar", "Per", "Cum", "Cmt"];

// ---------- toast ----------
let toastZaman = null;
/** Bildirim. ust: ekranın üstünde göster (alttaki "Neden içtin?" sorusunu örtmesin). */
export function toast(msg, ton, eylem, ust) {
  const el = $("#toast"), btn = $("#toast-act");
  el.dataset.tone = ton || "info";
  el.classList.toggle("ust", !!ust);
  $("#toast-msg").textContent = msg;
  if (eylem) {
    btn.hidden = false; btn.textContent = eylem.label;
    btn.onclick = () => { toastGizle(); eylem.fn(); };
  } else { btn.hidden = true; btn.onclick = null; }
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add("show"));
  clearTimeout(toastZaman);
  toastZaman = setTimeout(toastGizle, eylem ? 6500 : 3800);
}
/** Sayfa değişince: başka sayfanın bildirimi (ör. sayaçtaki "Geri al") yeni sayfada kalmasın. */
export function toastHemenGizle() {
  const el = $("#toast");
  el.classList.remove("show");
  clearTimeout(toastZaman);
  el.hidden = true;
  $("#toast-act").onclick = null;
}
export function toastGizle() {
  const el = $("#toast");
  el.classList.remove("show");
  clearTimeout(toastZaman);
  toastZaman = setTimeout(() => { el.hidden = true; }, 220);
}

// ---------- modal ----------
let sonOdak = null;
export const modal = { gorunum: null, kapaninca: null };

export function modalAc(html, tur, gorunum) {
  const m = $("#modal"), kutu = $("#modal-box");
  kutu.className = tur;
  m.classList.toggle("center", tur === "labelbox");
  kutu.innerHTML = html;
  if (m.hidden) sonOdak = document.activeElement;
  m.hidden = false;
  document.body.classList.add("modal-acik");
  modal.gorunum = gorunum || null;
  if (tur === "sheet") toastGizle();
  setTimeout(() => {
    const f = kutu.querySelector("[autofocus]") || kutu.querySelector("button,input,select,textarea");
    if (f) f.focus();
  }, 40);
}

export function modalKapat() {
  const m = $("#modal");
  if (m.hidden) return;
  m.hidden = true;
  $("#modal-box").innerHTML = "";
  document.body.classList.remove("modal-acik");
  const fn = modal.kapaninca;
  modal.gorunum = null; modal.kapaninca = null;
  if (fn) fn();
  if (sonOdak && sonOdak.focus && document.contains(sonOdak)) sonOdak.focus();
}

// ---------- ses ve titreşim ----------
let actx = null;
export function bip(tur, acik) {
  if (!acik) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    const tonlar = tur === "limit" ? [[880, 0], [660, 0.2], [880, 0.4]] : [[740, 0]];
    tonlar.forEach((tn) => {
      const o = actx.createOscillator(), g = actx.createGain(), t0 = actx.currentTime + tn[1];
      o.type = "sine"; o.frequency.value = tn[0];
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.17);
      o.connect(g); g.connect(actx.destination);
      o.start(t0); o.stop(t0 + 0.2);
    });
  } catch (e) {}
  try { if (navigator.vibrate) navigator.vibrate(tur === "limit" ? [140, 80, 140, 80, 220] : [90]); } catch (e) {}
}
