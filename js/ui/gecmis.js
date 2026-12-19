// "Kayıtları düzelt": herhangi bir günün kayıtlarını görme, saatini düzeltme, silme ve unutulan sigarayı
// saatiyle ekleme. Sayaçtaki "Geri al" ve "Sil" yalnızca bugün içindir; dünkü yanlış kayıt buradan düzeltilir.

import { D, bugun, gunKayitlari, limitOf, kayitEkle, kayitKaldir, kayitTasi, istekKaldir, yeniId, bildir } from "../durum.js";
import { gunEkle, gunSaati, gunAnahtari, anahtarTarih } from "../core/limit.js";
import { sigaraBasi } from "../core/para.js";
import { ETIKET_AD } from "../core/etiketler.js";
import { $, esc, hhmm, tarihBicim, modalAc, modalKapat, modal } from "./ortak.js";

let gun = null;          // gösterilen gün
let silOnay = null;      // "Silmek için tekrar dokun" bekleyen kayıt
let durumMetni = "";     // son işlemin sonucu (ekran okuyucu da duyar)

function gunIstekleri(g) { return D.istekler.filter((e) => e.gun === g); }

function markaAdi(e) {
  const b = D.cfg.brands.find((x) => x.id === e.b);
  return e.n || (b ? b.name : "Sigara");
}

/** Yeni kayıt için önerilen saat: bugünse şimdi, geçmiş günse 12:00. */
function oneriSaat() {
  return gun === bugun() ? hhmm(Date.now()) : "12:00";
}

function gecmisHTML() {
  const bg = bugun();
  const es = gunKayitlari(gun);
  const ist = gunIstekleri(gun);
  const satir = (e, tur) => {
    const sil = silOnay === e.id;
    const ad = tur === "kayit" ? markaAdi(e) : "İçmedim";
    const etiket = e.g ? ' <span class="etiket">' + ETIKET_AD[e.g] + "</span>" : "";
    return '<li class="gc-satir">' +
      (tur === "kayit"
        ? '<input type="time" class="input gc-saat" data-saat="' + esc(e.id) + '" value="' + hhmm(e.t) + '" aria-label="' + esc(ad) + ", " + hhmm(e.t) + ' kaydının saati">'
        : '<span class="gc-saat-metin">' + hhmm(e.t) + "</span>") +
      '<span class="gc-ad">' + esc(ad) + etiket + "</span>" +
      '<button class="del' + (sil ? " onay" : "") + '" type="button" data-gc-sil="' + esc(e.id) + '" data-tur="' + tur + '" aria-label="' +
        (sil ? "Silmek için tekrar dokun" : hhmm(e.t) + " " + esc(ad) + " kaydını sil") + '">' + (sil ? "Emin misin?" : "Sil") + "</button>" +
    "</li>";
  };
  const markalar = D.cfg.brands.map((b) =>
    '<option value="' + esc(b.id) + '"' + (b.id === D.cfg.active ? " selected" : "") + ">" + esc(b.name) + "</option>").join("");
  const L = limitOf(D.cfg.brands.find((b) => b.id === D.cfg.active) || D.cfg.brands[0], gun);
  return "" +
    '<div class="sheet-head"><h2 id="dlg-title">Kayıtları düzelt</h2><button class="icon-btn" type="button" data-gc="kapat">Kapat</button></div>' +
    '<p class="hint">Saatine dokunup düzeltebilir, yanlış kaydı silebilir ya da unuttuğun sigarayı saatiyle ekleyebilirsin.</p>' +
    '<div class="gc-gun">' +
      '<button class="icon-btn" type="button" data-gc="onceki" aria-label="Önceki gün">‹</button>' +
      '<div><label class="fl" for="gc-tarih">Gün</label>' +
      '<input type="date" id="gc-tarih" class="input" value="' + gun + '" max="' + bg + '"></div>' +
      '<button class="icon-btn" type="button" data-gc="sonraki" aria-label="Sonraki gün"' + (gun >= bg ? " disabled" : "") + ">›</button>" +
    "</div>" +
    '<p class="gc-baslik"><b>' + (gun === bg ? "Bugün" : tarihBicim.format(anahtarTarih(gun))) + "</b> · " + es.length + " sigara" +
      (ist.length ? " · " + ist.length + " kez içmedim" : "") + "</p>" +
    '<p class="gc-durum" id="gc-durum" role="status" aria-live="polite">' + esc(durumMetni) + "</p>" +
    '<ol class="log gc-liste">' + (es.length || ist.length
      ? es.map((e) => satir(e, "kayit")).join("") + ist.map((e) => satir(e, "istek")).join("")
      : '<li class="empty">Bu günde kayıt yok.</li>') + "</ol>" +
    '<form id="gc-ekle" class="sec gc-ekle" novalidate>' +
      "<h3>Unutulan sigarayı ekle</h3>" +
      '<div class="row2">' +
        '<div><label class="fl" for="gc-yeni-saat">Saat</label><input type="time" id="gc-yeni-saat" class="input" value="' + oneriSaat() + '"></div>' +
        '<div><label class="fl" for="gc-yeni-marka">Marka</label><select id="gc-yeni-marka" class="input">' + markalar + "</select></div>" +
      "</div>" +
      '<p class="hint">Kayıt, o günün limitiyle (' + L + ") ve markanın şimdiki fiyatıyla eklenir.</p>" +
      '<button type="submit" class="btn primary wide-btn">Ekle</button>' +
    "</form>";
}

function ciz(odak) {
  if (modal.gorunum !== "gecmis") return;
  const kutu = $("#modal-box");
  const kaydir = kutu.scrollTop;
  kutu.innerHTML = gecmisHTML();
  kutu.scrollTop = kaydir;
  if (odak) { const f = kutu.querySelector(odak); if (f) f.focus(); }
}

/** Gün ve saatten an; gelecekteyse ya da başka güne düşüyorsa hata metni. */
function anHesapla(saat) {
  if (!/^\d{2}:\d{2}$/.test(saat || "")) return { hata: "Bir saat seç." };
  const t = gunSaati(gun, saat, D.cfg.dayStart);
  if (t > Date.now()) return { hata: "Bu saat henüz gelmedi; gelecekteki bir saate kayıt eklenemez." };
  if (gunAnahtari(t, D.cfg.dayStart) !== gun) return { hata: "Bu saat başka bir güne düşüyor." };
  return { t };
}

function gunSec(g) {
  const bg = bugun();
  gun = g > bg ? bg : g;
  silOnay = null;
  durumMetni = "";
  ciz();
}

export function gecmisAc(g) {
  gun = g || bugun();
  silOnay = null;
  durumMetni = "";
  modalAc(gecmisHTML(), "sheet", "gecmis");
  modal.kapaninca = () => { gun = null; silOnay = null; durumMetni = ""; };
}

export function gecmisKur() {
  const kutu = $("#modal-box");
  kutu.addEventListener("click", (ev) => {
    if (modal.gorunum !== "gecmis" || !D.hazir) return;
    const b = ev.target.closest("[data-gc], [data-gc-sil]");
    if (!b) return;
    if (b.dataset.gc === "kapat") { modalKapat(); return; }
    if (b.dataset.gc === "onceki") { gunSec(gunEkle(gun, -1)); $('[data-gc="onceki"]').focus(); return; }
    if (b.dataset.gc === "sonraki") { gunSec(gunEkle(gun, 1)); const f = $('[data-gc="sonraki"]'); (f && !f.disabled ? f : $("#gc-tarih")).focus(); return; }
    const id = b.dataset.gcSil;
    if (id) {
      if (silOnay !== id) { silOnay = id; ciz('[data-gc-sil="' + CSS.escape(id) + '"]'); return; }
      silOnay = null;
      if (b.dataset.tur === "istek") { istekKaldir(id); durumMetni = "İçmedim kaydı silindi."; }
      else {
        const e = D.kayitlar.find((x) => x.id === id);
        kayitKaldir(id);
        durumMetni = (e ? hhmm(e.t) + " kaydı" : "Kayıt") + " silindi.";
      }
      bildir();
      ciz("#gc-durum");
    }
  });
  kutu.addEventListener("change", (ev) => {
    if (modal.gorunum !== "gecmis" || !D.hazir) return;
    const t = ev.target;
    if (t.id === "gc-tarih") { if (/^\d{4}-\d{2}-\d{2}$/.test(t.value)) gunSec(t.value); return; }
    const id = t.dataset && t.dataset.saat;
    if (!id) return;
    const e = D.kayitlar.find((x) => x.id === id);
    if (!e || t.value === hhmm(e.t)) return;
    const r = anHesapla(t.value);
    if (r.hata) { durumMetni = r.hata; ciz('[data-saat="' + CSS.escape(id) + '"]'); return; }
    kayitTasi(id, r.t);
    durumMetni = "Saat " + t.value + " olarak düzeltildi.";
    bildir();
    ciz('[data-saat="' + CSS.escape(id) + '"]');
  });
  kutu.addEventListener("submit", (ev) => {
    if (ev.target.id !== "gc-ekle" || modal.gorunum !== "gecmis") return;
    ev.preventDefault();
    if (!D.hazir) return;
    const r = anHesapla($("#gc-yeni-saat").value);
    if (r.hata) { durumMetni = r.hata; ciz("#gc-yeni-saat"); return; }
    const b = D.cfg.brands.find((x) => x.id === $("#gc-yeni-marka").value) || D.cfg.brands[0];
    const e = { id: yeniId(), t: r.t, gun, b: b.id, n: b.name, l: limitOf(b, gun) };
    const f = sigaraBasi(b);
    if (f != null) e.f = f;
    kayitEkle(e);
    durumMetni = hhmm(e.t) + " " + b.name + " eklendi.";
    bildir();
    ciz("#gc-durum");
  });
}
