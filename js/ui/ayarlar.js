// Ayarlar sayfası: markalar, kayıt, uyarılar, hedefler (aralık, azaltma planı), genel (gün başlangıcı, tema),
// yedek (hatırlatma, dışa aktarma, geri yükleme), uygulama bilgisi.

import { D, ayarGuncelle, iceAktar, bugun, etkin, limitOf, kayitlariYaz, bildir } from "../durum.js";
import { TURLER, tamSayi, ADET_VARSAYILAN, ARALIKLAR } from "../core/ayarlar.js";
import { paraOku, sigaraBasi, fiyatDamgasi } from "../core/para.js";
import { planLimiti, planAdimlari, planHaftasi, hedefGunu } from "../core/plan.js";
import { pad } from "../core/limit.js";
import { ANAHTAR, lsOku, lsYaz } from "../core/anahtarlar.js";
import { cesitListesi, aramaMetni } from "../core/arama.js";
import { yedekCoz, yedekOlustur } from "../core/yedek.js";
import { csvOlustur, yedekDosyaAdi, csvDosyaAdi } from "../core/disa.js";
import * as depo from "../store.js";
import { SURUM } from "../surum.js";
import { $, esc, toast, modalAc, modalKapat, modal, tl, fiyatMetni, kisaTarih, tarih } from "./ortak.js";
import { veriYukle } from "../veri.js";
import { platform } from "./kurulum.js";
import { gecmisAc } from "./gecmis.js";

let duzenlenen = null;     // marka formundaki taslak
let msListe = null;        // "Listeden seç": Rehber'deki sigara listesi (marka + çeşit)
let msAdet = null;         // resmî paketteki adet (data/sigaralar.json)
let planTaslak = null;     // plan formundaki taslak
let gelenYedek = null;     // içe aktarma önizlemesi
let uzerineOnay = false;
let kalici = null;

const TEMA_ADI = { sistem: "Sistem", acik: "Açık", koyu: "Koyu" };

function ayarlarHTML() {
  const cfg = D.cfg;
  const gun = bugun();
  const satirlar = cfg.brands.map((b) => {
    const on = b.id === cfg.active;
    const lim = limitOf(b, gun);
    return '<li class="brow' + (on ? " on" : "") + '">' +
      '<button class="brow-main" type="button" data-act="activate" data-id="' + esc(b.id) + '" aria-pressed="' + on + '">' +
        '<span class="radio" aria-hidden="true"></span>' +
        '<span class="brow-text"><b>' + esc(b.name) + "</b><small>" + TURLER[b.type].label + " · " +
          (b.fiyat ? tl(b.fiyat, !Number.isInteger(b.fiyat)) + " · " + b.adet + "'li" : "fiyat yok") +
          (lim !== b.limit ? " · planla " + b.limit + " → " + (lim === 0 ? "0 (bırakma)" : lim) : "") + "</small></span>" +
        '<span class="brow-lim"><b>' + lim + "</b><small>/gün</small></span>" +
      "</button>" +
      '<button class="icon-btn" type="button" data-act="edit" data-id="' + esc(b.id) + '" aria-label="' + esc(b.name) + ' markasını düzenle">Düzenle</button>' +
    "</li>";
  }).join("");
  const saatler = [0, 1, 2, 3, 4, 5, 6].map((h) =>
    '<option value="' + h + '"' + (cfg.dayStart === h ? " selected" : "") + ">" + pad(h) + ":00</option>").join("");
  const dkler = ARALIKLAR.indexOf(cfg.aralik.dk) >= 0 ? ARALIKLAR : ARALIKLAR.concat(cfg.aralik.dk).sort((a, b) => a - b);
  const aralikSecenek = dkler.map((m) =>
    '<option value="' + m + '"' + (cfg.aralik.dk === m ? " selected" : "") + ">" + (m < 60 ? m + " dk" : (m / 60 | 0) + " sa" + (m % 60 ? " " + (m % 60) + " dk" : "")) + "</option>").join("");
  const temalar = Object.keys(TEMA_ADI).map((k) =>
    '<label class="seg-opt"><input type="radio" name="set-tema" value="' + k + '"' + (cfg.tema === k ? " checked" : "") + "><span>" + TEMA_ADI[k] + "</span></label>").join("");

  const depoMetni = D.mod === "idb" ? "Bu cihazda (IndexedDB)"
    : D.mod === "local" ? "Bu cihazda (localStorage)"
    : "Kalıcı değil: bu tarayıcı kayıt tutmuyor";
  const kaliciMetni = kalici === null ? "" : (kalici ? " · kalıcı depolama izni var" : " · kalıcı depolama izni yok");
  const surum = SURUM.indexOf("__") === 0 ? "geliştirme" : SURUM;

  return "" +
    '<section class="sec"><h2 class="sec-h">Markalar</h2>' +
      '<p class="hint">Seçtiğin marka, + düğmesiyle kaydedilir ve kalan hakkın onun limitine göre hesaplanır.</p>' +
      '<ul class="brows">' + satirlar + "</ul>" +
      '<button class="wide" type="button" data-act="new-brand">+ Marka ekle</button>' +
    "</section>" +
    '<section class="sec"><h2 class="sec-h">Kayıt</h2>' +
      '<label class="setrow" for="set-neden"><div><b>"Neden içtin?" diye sor</b><small>Her kayıttan sonra (ve "içmedim" deyince) isteğe bağlı tek dokunuşla not; İstatistik\'te görünür</small></div>' +
        '<input type="checkbox" id="set-neden" class="switch"' + (cfg.etiketSor ? " checked" : "") + "></label>" +
      '<button class="setrow link" type="button" data-act="gecmis"><div><b>Geçmiş kayıtları düzelt</b><small>Unuttuğun sigarayı saatiyle ekle, saatini düzelt ya da önceki günlerin kaydını sil</small></div><span aria-hidden="true">›</span></button>' +
    "</section>" +
    '<section class="sec"><h2 class="sec-h">Uyarılar</h2>' +
      '<div class="setrow"><div><b>Önceden uyar</b><small>' + (cfg.warnAt ? "Son " + cfg.warnAt + " hak kalınca sarı uyarı" : "Kapalı, yalnızca limitte uyarır") + "</small></div>" +
        '<div class="stepper"><button type="button" data-act="warn-dec" aria-label="Önceden uyarıyı azalt">−</button><output aria-live="polite">' + cfg.warnAt + '</output><button type="button" data-act="warn-inc" aria-label="Önceden uyarıyı artır">+</button></div></div>' +
      '<label class="setrow" for="set-sound"><div><b>Ses ve titreşim</b><small>Uyarılarda kısa ses, destekleyen telefonlarda titreşim</small></div>' +
        '<input type="checkbox" id="set-sound" class="switch"' + (cfg.sound ? " checked" : "") + "></label>" +
    "</section>" +
    '<section class="sec"><h2 class="sec-h">Hedefler</h2>' +
      '<label class="setrow" for="set-aralik"><div><b>Aralık hedefi</b><small>İki sigara arasında en az bu kadar bekle; erken basarsan sorar</small></div>' +
        '<input type="checkbox" id="set-aralik" class="switch"' + (cfg.aralik.acik ? " checked" : "") + "></label>" +
      (cfg.aralik.acik
        ? '<label class="setrow" for="set-aralik-dk"><div><b>En az</b><small>Son sigaradan sonra geçmesi gereken süre</small></div>' +
          '<select id="set-aralik-dk">' + aralikSecenek + "</select></label>"
        : "") +
      '<div class="setrow"><div><b>Kademeli azaltma planı</b><small>' + planOzeti() + "</small></div>" +
        '<button class="icon-btn" type="button" data-act="plan-ac">' + (cfg.plan ? "Düzenle" : "Kur") + "</button></div>" +
    "</section>" +
    '<section class="sec"><h2 class="sec-h">Genel</h2>' +
      '<label class="setrow" for="set-day"><div><b>Yeni gün başlangıcı</b><small>Gece yarısından sonra içtiklerin önceki güne sayılsın istersen ileri al. Değişince kayıtlar yeni saate göre günlere dağıtılır.</small></div>' +
        '<select id="set-day">' + saatler + "</select></label>" +
      '<fieldset class="fs"><legend class="fl">Tema</legend><div class="seg seg3">' + temalar + "</div></fieldset>" +
    "</section>" +
    '<section class="sec" id="yedek-bolum"><h2 class="sec-h">Yedek</h2>' +
      (yedekGerekli(Date.now(), false) ? '<p class="not yedek-uyari" role="status"><b>Yedek alma zamanı.</b> ' + esc(yedekHatirlatmaMetni()) + "</p>" : "") +
      '<p class="hint">Kayıtların yalnızca bu cihazda durur. Telefon değiştirirken ya da tarayıcı verileri silinirse diye ara sıra yedek al; dosyayı nereye kaydedeceğini sen seçersin. ' +
        '<span id="son-yedek">' + sonYedekMetni() + "</span></p>" +
      '<div class="row2 yedek-btn"><button class="btn primary" type="button" data-act="yedek-json">Yedek al (JSON)</button>' +
        '<button class="btn" type="button" data-act="yedek-csv">Excel için CSV</button></div>' +
      '<p class="hint">JSON yedeği bu uygulamaya geri yüklenir. CSV yalnızca tabloda incelemek içindir, geri yüklenmez.</p>' +
      '<button class="btn" type="button" data-act="ice-aktar">Yedekten geri yükle</button>' +
    "</section>" +
    '<section class="sec"><h2 class="sec-h">Uygulama</h2>' +
      '<a class="setrow link" href="#/kurulum"><div><b>Telefona kur</b><small>Kurulum adımları, ana ekrana tek dokunuş tuşları</small></div><span aria-hidden="true">›</span></a>' +
      '<div class="setrow"><div><b>Kayıtların yeri</b><small id="depo-durum">' + depoMetni + kaliciMetni + "</small></div></div>" +
      '<div class="setrow"><div><b>Sürüm</b><small>' + esc(surum) + "</small></div></div>" +
    "</section>";
}

export function ayarlarCiz() {
  const kutu = $("#ayarlar-icerik");
  if (!kutu) return;
  const a = document.activeElement;
  let anahtar = null;
  if (a && kutu.contains(a)) {
    if (a.id) anahtar = "#" + a.id;
    else if (a.name && a.type === "radio") anahtar = 'input[name="' + a.name + '"][value="' + a.value + '"]';
    else if (a.dataset && a.dataset.act) anahtar = '[data-act="' + a.dataset.act + '"]' + (a.dataset.id ? '[data-id="' + CSS.escape(a.dataset.id) + '"]' : "");
  }
  kutu.innerHTML = ayarlarHTML();
  if (anahtar) { try { const f = kutu.querySelector(anahtar); if (f) f.focus(); } catch (e) {} }
}

// ---------- marka formu ----------
function markaFormHTML() {
  const yeni = !duzenlenen.id;
  const secenekler = Object.keys(TURLER).map((k) =>
    '<label class="seg-opt"><input type="radio" name="bf-type" value="' + k + '"' + (duzenlenen.type === k ? " checked" : "") + ">" +
      "<span>" + TURLER[k].label + "<small>öneri " + TURLER[k].def + " / gün</small></span></label>").join("");
  return "" +
    '<div class="sheet-head"><h2 id="dlg-title">' + (yeni ? "Yeni marka" : "Markayı düzenle") + '</h2><button class="icon-btn" type="button" data-act="back">Kapat</button></div>' +
    '<form id="bf" class="bf" novalidate>' +
      '<label class="fl" for="bf-name">Marka adı</label>' +
      '<input id="bf-name" class="input" maxlength="40" autocomplete="off" placeholder="Örn. Marlboro Touch" value="' + esc(duzenlenen.name) + '">' +
      '<p class="err" id="bf-err" hidden>Bir marka adı yaz.</p>' +
      '<button type="button" class="btn bf-liste" data-act="bf-liste">Listeden seç</button>' +
      '<p class="hint">Listeden seçersen yalnızca marka adı ve paketteki adet dolar; tür ve fiyatı sen seç.</p>' +
      '<fieldset class="fs"><legend class="fl">Tür</legend><div class="seg">' + secenekler + "</div></fieldset>" +
      '<div class="fl" id="bf-lim-label" style="margin-top:6px">Günlük limit</div>' +
      '<div class="stepper big" role="group" aria-labelledby="bf-lim-label"><button type="button" data-act="lim-dec" aria-label="Limiti azalt">−</button><output id="bf-limit" aria-live="polite">' + duzenlenen.limit + '</output><button type="button" data-act="lim-inc" aria-label="Limiti artır">+</button></div>' +
      '<p class="hint">Tür seçince limit öneriye ayarlanır; sonra istediğin gibi değiştirebilirsin.</p>' +
      planNotuHTML() +
      '<div class="row2 fiyat-satir">' +
        '<div><label class="fl" for="bf-fiyat">Paket fiyatı (₺)</label>' +
        '<input id="bf-fiyat" class="input" inputmode="decimal" autocomplete="off" placeholder="Örn. 105" value="' + esc(duzenlenen.fiyatMetin) + '"></div>' +
        '<div><label class="fl" for="bf-adet">Paketteki adet</label>' +
        '<input id="bf-adet" class="input" inputmode="numeric" pattern="[0-9]*" autocomplete="off" value="' + esc(duzenlenen.adetMetin) + '"></div>' +
      "</div>" +
      '<p class="err" id="bf-fiyat-err" hidden></p>' +
      '<p class="hint" id="bf-fiyat-not">' + fiyatNotu() + "</p>" +
      '<div class="row2"><button type="button" class="btn" data-act="back">Vazgeç</button><button type="submit" class="btn primary">Kaydet</button></div>' +
      (!yeni && D.cfg.brands.length > 1 ? '<button type="button" class="btn danger" data-act="bf-del" id="bf-del">Markayı sil</button>' : "") +
    "</form>";
}

/** Plan açıksa sayaçtaki limit plandan gelir; formdaki limit o sırada yalnızca diğer markaların oranını belirler. */
function planNotuHTML() {
  const p = D.cfg.plan;
  if (!p || !duzenlenen.id) return "";
  const b = D.cfg.brands.find((x) => x.id === duzenlenen.id);
  if (!b) return "";
  const lim = limitOf(b, bugun());
  return '<p class="not plan-notu" id="bf-plan-not"><b>Azaltma planı açık.</b> Bu markanın limiti şu an plandan geliyor: <b>' +
    (lim === 0 ? "0 (bırakma)" : lim) + "</b>. Buradaki limit plan bitince geçerli olur" +
    (b.id === p.marka ? "." : "; plan sürerken bu markanın limiti, buradaki değerin plan oranında küçültülmüş hâlidir.") + "</p>";
}

// ---------- "Listeden seç": Türkiye'de satış belgesi olan sigaralar ----------
function markaSecHTML() {
  return "" +
    '<div class="sheet-head"><h2 id="dlg-title">Listeden seç</h2><button class="icon-btn" type="button" data-act="ms-geri">Geri</button></div>' +
    '<p class="hint">Türkiye\'de satış belgesi olan sigaralar (resmî TADAB listesi). Sıra listedeki gibidir; öneri değildir.</p>' +
    '<div><label class="fl" for="ms-q">Ara</label>' +
    '<input type="search" id="ms-q" class="input" autocomplete="off" enterkeyhint="search" placeholder="Örn. Marlboro" autofocus></div>' +
    '<p class="rh-sayi" id="ms-sayi" aria-live="polite"></p>' +
    '<div id="ms-icerik">' + (msListe ? msListeHTML() : '<p class="hint">Yükleniyor…</p>') + "</div>";
}

function msListeHTML() {
  return '<ul class="ms-liste">' + msListe.map((x, i) =>
    '<li><button type="button" class="ms-sec" data-act="ms-sec" data-i="' + i + '">' + esc(x.ad) + "<small>" + esc(x.sirket) + "</small></button></li>").join("") +
    "</ul>" +
    '<p class="not" id="ms-yok" hidden>Sonuç yok. Listede yoksa geri dönüp adı kendin yaz.</p>';
}

function msFiltre() {
  if (!msListe || !$("#ms-icerik .ms-liste")) return;
  const kel = aramaMetni($("#ms-q").value).split(/\s+/).filter(Boolean);
  let n = 0;
  document.querySelectorAll("#ms-icerik .ms-liste li").forEach((li, i) => {
    const ok = kel.every((k) => msListe[i].ara.includes(k));
    li.hidden = !ok;
    if (ok) n++;
  });
  $("#ms-sayi").textContent = n ? n + " çeşit" : "";
  $("#ms-yok").hidden = n > 0;
}

function markaSecAc() {
  modalAc(markaSecHTML(), "sheet", "marka-sec");
  if (msListe) { msFiltre(); return; }
  veriYukle("sigaralar").then((d) => {
    msListe = cesitListesi(d);
    msAdet = d.ortak.adet.metin;
    if (modal.gorunum === "marka-sec") { $("#ms-icerik").innerHTML = msListeHTML(); msFiltre(); }
  }, () => {
    if (modal.gorunum === "marka-sec") $("#ms-icerik").innerHTML = '<p class="not">Liste yüklenemedi. Geri dönüp adı kendin yazabilirsin.</p>';
  });
}

/** Seçilen çeşit yalnızca adı ve paketteki adedi doldurur; tür, limit ve fiyat olduğu gibi kalır. */
function markaFormunaDon(secilen) {
  if (secilen) {
    duzenlenen.name = secilen.ad.slice(0, 40);
    if (msAdet) duzenlenen.adetMetin = msAdet;
  }
  modalAc(markaFormHTML(), "sheet", "marka");
  setTimeout(() => { const f = $(secilen ? "#bf-name" : '[data-act="bf-liste"]'); if (f) f.focus(); }, 60);
}

function fiyatOku() {
  const fiyat = paraOku(duzenlenen.fiyatMetin);
  const adetMetin = String(duzenlenen.adetMetin).trim();
  const adet = /^\d+$/.test(adetMetin) ? parseInt(adetMetin, 10) : NaN;
  return { fiyat, adet };
}

function fiyatNotu() {
  const { fiyat, adet } = fiyatOku();
  if (fiyat > 0 && adet >= 1 && adet <= 50) return "Sigara başı " + tl(sigaraBasi({ fiyat, adet }), true) + ". Fiyat değişince yenisini yaz; önceki kayıtlar (fiyat yazılmadan önce girilenler de) eski fiyatla kalır.";
  return "İsteğe bağlı. Yazarsan bugün, bu hafta ve bu ay ne harcadığını görürsün.";
}

export function markaFormuAc(id) {
  const b = id ? D.cfg.brands.find((x) => x.id === id) : null;
  duzenlenen = b ? { id: b.id, name: b.name, type: b.type, limit: b.limit, fiyatMetin: fiyatMetni(b.fiyat), adetMetin: String(b.adet), silOnay: false }
                 : { id: null, name: "", type: "orta", limit: TURLER.orta.def, fiyatMetin: "", adetMetin: String(ADET_VARSAYILAN), silOnay: false };
  modalAc(markaFormHTML(), "sheet", "marka");
  modal.kapaninca = () => { duzenlenen = null; };
  if (!b) setTimeout(() => { const n = $("#bf-name"); if (n) n.focus(); }, 60);
}

function markaKaydet() {
  const ad = (duzenlenen.name || "").trim();
  if (!ad) { $("#bf-err").hidden = false; $("#bf-name").focus(); return; }
  const { fiyat, adet } = fiyatOku();
  const fe = $("#bf-fiyat-err");
  if (Number.isNaN(fiyat) || fiyat === 0 || fiyat > 100000) {
    fe.textContent = "Fiyatı rakamla yaz, örneğin 105 ya da 105,50."; fe.hidden = false; $("#bf-fiyat").focus(); return;
  }
  if (!(adet >= 1 && adet <= 50)) {
    fe.textContent = "Paketteki adet 1 ile 50 arasında olmalı."; fe.hidden = false; $("#bf-adet").focus(); return;
  }
  const d = duzenlenen;
  if (d.id) {
    // Fiyatı olmayan eski kayıtlar o ana kadar markanın fiyatıyla gösterildi; fiyat değişince geçmiş değişmesin.
    const eski = D.cfg.brands.find((b) => b.id === d.id);
    if (eski) kayitlariYaz(fiyatDamgasi(D.kayitlar, eski, { id: d.id, fiyat, adet }));
  }
  ayarGuncelle((c) => {
    if (d.id) {
      c.brands.forEach((b) => { if (b.id === d.id) { b.name = ad; b.type = d.type; b.limit = d.limit; b.fiyat = fiyat; b.adet = adet; } });
    } else {
      const id = "b" + Date.now().toString(36);
      c.brands.push({ id, name: ad, type: d.type, limit: d.limit, fiyat, adet });
      c.active = id;
    }
  });
  toast(d.id ? "Marka güncellendi" : ad + " eklendi ve seçildi", "info");
  modalKapat();
}

// ---------- dışa aktarma ----------
const YEDEK_GUN = 30;                  // son yedekten (ya da ilk kayıttan) bu kadar gün geçince hatırlatılır
const GUN_MS = 86400000;

function sonYedek() {
  const v = lsOku(ANAHTAR.SON_YEDEK);
  const t = v ? Date.parse(v) : NaN;
  return Number.isFinite(t) ? t : null;
}

function sonYedekMetni() {
  const t = sonYedek();
  if (t == null) return "Bu cihazda henüz yedek alınmadı.";
  const d = new Date(t);
  return "Son yedek: " + pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear() + ".";
}

/**
 * Yedek hatırlatması gerekli mi? Son yedekten (hiç yedek yoksa ilk kayıttan) 30 gün geçtiyse ve
 * sayaçtaki hatırlatma ertelenmediyse (Ayarlar'daki not ertelenmez). Kayıt yoksa yedeklenecek bir şey de yoktur.
 */
export function yedekGerekli(simdi = Date.now(), ertelemeSayilsin = true) {
  if (!D.hazir || !D.kayitlar.length) return false;
  const ertele = Date.parse(lsOku(ANAHTAR.YEDEK_ERTELE) || "");
  if (ertelemeSayilsin && Number.isFinite(ertele) && ertele > simdi) return false;
  const son = sonYedek();
  const ref = son != null ? son : D.kayitlar[0].t;
  return simdi - ref > YEDEK_GUN * GUN_MS;
}

export function yedekHatirlatmaMetni(simdi = Date.now()) {
  const son = sonYedek();
  return son == null
    ? "Kayıtların yalnızca bu telefonda ve hiç yedeğin yok."
    : "Son yedeğin " + Math.floor((simdi - son) / GUN_MS) + " gün önce alındı.";
}

/** Sayaçtaki hatırlatma kapatılınca bir hafta gösterilmez (Ayarlar'daki not durur). */
export function yedekErtele() {
  lsYaz(ANAHTAR.YEDEK_ERTELE, new Date(Date.now() + 7 * GUN_MS).toISOString());
}

function indir(ad, metin, tur) {
  const url = URL.createObjectURL(new Blob([metin], { type: tur }));
  const a = document.createElement("a");
  a.href = url; a.download = ad; a.hidden = true;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

/** Dosyayı kaydeder: iPhone'da paylaşım menüsüyle, diğerlerinde indirerek. "iptal" | "tamam" döner. */
async function disaVer(ad, metin, tur) {
  // iPhone/iPad: indirilen dosya ana ekran uygulamasında kaybolabildiği için paylaşım menüsü ("Dosyalar'a Kaydet") kullanılır.
  if (platform() === "ios" && navigator.canShare && typeof File === "function") {
    const dosya = new File([metin], ad, { type: tur });
    if (navigator.canShare({ files: [dosya] })) {
      try { await navigator.share({ files: [dosya], title: ad }); return "tamam"; }
      catch (e) { if (e && e.name === "AbortError") return "iptal"; }
    }
  }
  indir(ad, metin, tur);
  return "tamam";
}

async function yedekAl(tur) {
  const veri = { ayarlar: D.cfg, kayitlar: D.kayitlar, istekler: D.istekler };
  let sonuc;
  if (tur === "json") {
    sonuc = await disaVer(yedekDosyaAdi(), JSON.stringify(yedekOlustur(veri), null, 1), "application/json");
    if (sonuc === "tamam") {
      lsYaz(ANAHTAR.SON_YEDEK, new Date().toISOString());
      lsYaz(ANAHTAR.YEDEK_ERTELE, "");
      bildir();       // Ayarlar'daki ve sayaçtaki hatırlatma kalksın
      toast("Yedek hazır · " + D.kayitlar.length + " kayıt", "info");
    }
  } else {
    sonuc = await disaVer(csvDosyaAdi(), csvOlustur(veri), "text/csv;charset=utf-8");
    if (sonuc === "tamam") toast("CSV hazır · Excel ya da Google E-Tablolar'da açılır", "info");
  }
}

// ---------- azaltma planı ----------
function planOzeti() {
  const p = D.cfg.plan;
  if (!p) return "Limitin her birkaç haftada 1 azalsın";
  const lim = planLimiti(p, bugun());
  if (p.hedef === 0 && lim === 0) return "Bıraktın · bırakma günü " + kisaTarih(hedefGunu(p));
  return "Bu hafta " + lim + " · " + (p.hedef === 0 ? "hedef: bırakmak, " + kisaTarih(hedefGunu(p)) : "hedef " + p.hedef) + " · " +
    (p.hafta === 1 ? "her hafta" : p.hafta + " haftada bir") + " 1 azalır";
}

/** Planın bağlı olduğu marka; silindiyse null (kaydedince seçili markaya bağlanır). */
function planMarkasi(t) { return D.cfg.brands.find((b) => b.id === t.marka) || null; }

function planFormHTML() {
  const t = planTaslak, cfg = D.cfg;
  const bagli = planMarkasi(t);
  const birakma = t.hedef === 0;
  const taslakPlan = { baslangic: t.baslangic, hedef: t.hedef, hafta: t.hafta, gun: t.gun, marka: t.marka };
  const simdiki = planHaftasi(taslakPlan, bugun());
  const adimlar = planAdimlari(taslakPlan).map((a) => {
    const simdi = simdiki + 1 >= a.ilkHafta && (a.sonHafta == null || simdiki + 1 <= a.sonHafta);
    const hafta = a.sonHafta == null ? a.ilkHafta + ". hafta ve sonrası" : (a.ilkHafta === a.sonHafta ? a.ilkHafta + ". hafta" : a.ilkHafta + ".–" + a.sonHafta + ". hafta");
    return '<li' + (simdi ? ' class="simdi"' : "") + "><span>" + (a.limit === 0 ? "Bırakma günü ve sonrası" : hafta) + "</span><small>" + kisaTarih(a.gun) + "</small><b>" + a.limit + "</b></li>";
  }).join("");
  const stepper = (ad, deger, etiket) =>
    '<div class="stepper" role="group" aria-label="' + etiket + '"><button type="button" data-act="' + ad + '-dec" aria-label="' + etiket + ' azalt">−</button>' +
    '<output id="' + ad + '" aria-live="polite">' + deger + '</output><button type="button" data-act="' + ad + '-inc" aria-label="' + etiket + ' artır">+</button></div>';
  return "" +
    '<div class="sheet-head"><h2 id="dlg-title">Azaltma planı</h2><button class="icon-btn" type="button" data-act="back">Kapat</button></div>' +
    (bagli
      ? '<p class="hint">Plan <b>' + esc(bagli.name) + "</b> markasına göre kurulur. Diğer markaların limiti aynı oranda değişir. Haftalar planın başladığı günden sayılır.</p>"
      : '<p class="not" id="pl-marka-yok"><b>Planın bağlı olduğu marka silindi.</b> Diğer markalar şu an başlangıç limitine (' + t.baslangic + ") göre ölçekleniyor. " +
        "Kaydedersen plan <b>" + esc(etkin().name) + "</b> markasına bağlanır.</p>") +
    '<div class="sec">' +
      '<div class="setrow"><div><b>Başlangıç limiti</b><small>İlk hafta günde</small></div>' + stepper("pl-bas", t.baslangic, "Başlangıç limitini") + "</div>" +
      '<label class="setrow" for="pl-birak"><div><b>Hedef: bırakmak</b><small>Limit 0\'a iner; son adımın günü bırakma günün olur</small></div>' +
        '<input type="checkbox" id="pl-birak" class="switch"' + (birakma ? " checked" : "") + "></label>" +
      (birakma ? "" : '<div class="setrow"><div><b>Hedef limit</b><small>Planın sonunda günde</small></div>' + stepper("pl-hedef", t.hedef, "Hedef limiti") + "</div>") +
      '<div class="setrow"><div><b>Kaç haftada bir</b><small>Limit bu kadar haftada 1 azalır</small></div>' + stepper("pl-hafta", t.hafta, "Hafta sayısını") + "</div>" +
    "</div>" +
    '<div class="sec"><h3>Takvim</h3><ol class="plan-adimlar">' + adimlar + "</ol>" +
      '<p class="hint">' + (birakma
        ? "Bırakma günün: <b>" + kisaTarih(hedefGunu(taslakPlan)) + "</b>. O günden sonra her sigara limiti aşar; Destek sayfasındaki sağlık çizelgesi son sigaradan bu yana geçen süreyi gösterir."
        : "Hedefe " + kisaTarih(hedefGunu(taslakPlan)) + " tarihinde ulaşırsın.") + "</p></div>" +
    '<div class="row2"><button type="button" class="btn" data-act="back">Vazgeç</button>' +
      '<button type="button" class="btn primary" data-act="pl-kaydet">' + (cfg.plan ? "Kaydet" : "Planı başlat") + "</button></div>" +
    (cfg.plan ? '<button type="button" class="btn danger" data-act="pl-bitir">' + (t.bitirOnay ? "Bitirmek için tekrar dokun" : "Planı bitir") + "</button>" : "");
}

function planFormuCiz() {
  const kutu = $("#modal-box");
  const a = document.activeElement, odak = a && a.dataset ? a.dataset.act : null;
  const kaydir = kutu.scrollTop;
  const birakOdak = a && a.id === "pl-birak";
  kutu.innerHTML = planFormHTML();
  kutu.scrollTop = kaydir;
  if (odak) { const f = kutu.querySelector('[data-act="' + odak + '"]'); if (f) f.focus(); }
  if (birakOdak) $("#pl-birak").focus();
}

function planFormuAc() {
  const p = D.cfg.plan, b = etkin();
  planTaslak = p
    ? { baslangic: p.baslangic, hedef: p.hedef, hafta: p.hafta, gun: p.gun, marka: p.marka, bitirOnay: false }
    : { baslangic: Math.max(2, b.limit), hedef: Math.max(1, Math.round(b.limit / 2)), hafta: 2, gun: bugun(), marka: b.id, bitirOnay: false };
  if (planTaslak.hedef >= planTaslak.baslangic) planTaslak.hedef = planTaslak.baslangic - 1;
  modalAc(planFormHTML(), "sheet", "plan");
  modal.kapaninca = () => { planTaslak = null; };
}

function planAdim(act) {
  const t = planTaslak;
  const d = act.endsWith("-inc") ? 1 : -1;
  if (act.indexOf("pl-bas") === 0) { t.baslangic = Math.max(t.hedef === 0 ? 1 : 2, Math.min(60, t.baslangic + d)); if (t.hedef >= t.baslangic) t.hedef = t.baslangic - 1; }
  else if (act.indexOf("pl-hedef") === 0) t.hedef = Math.max(1, Math.min(t.baslangic - 1, t.hedef + d));
  else if (act.indexOf("pl-hafta") === 0) t.hafta = Math.max(1, Math.min(8, t.hafta + d));
  planFormuCiz();
}

// ---------- yedekten geri yükleme ----------
function iceAktarHTML() {
  return "" +
    '<div class="sheet-head"><h2 id="dlg-title">Yedekten geri yükle</h2><button class="icon-btn" type="button" data-act="ia-kapat">Kapat</button></div>' +
    '<p class="hint">Aldığın JSON yedeğini seç (eski sürümlerin yedekleri de okunur). Dosya telefonundan dışarı gönderilmez.</p>' +
    '<label class="btn primary dosya-sec">Dosya seç<input type="file" id="ia-dosya" accept=".json,application/json,text/plain"></label>' +
    '<details class="yapistir"><summary>Ya da yedek metnini yapıştır</summary>' +
      '<label class="fl" for="ia-metin">Yedek metni</label>' +
      '<textarea id="ia-metin" class="input" rows="5" spellcheck="false" autocomplete="off"></textarea>' +
      '<button class="btn" type="button" data-act="ia-oku">Metni oku</button>' +
    "</details>" +
    '<p class="err" id="ia-hata" role="alert" hidden></p>' +
    '<div id="ia-onizleme" aria-live="polite"></div>';
}

function onizlemeCiz() {
  const el = $("#ia-onizleme");
  if (!el) return;
  if (!gelenYedek) { el.innerHTML = ""; return; }
  const g = gelenYedek;
  const kaynak = g.kaynakSema === 0 ? "Eski tarayıcı sürümü" : "Bu uygulamanın yedeği";
  const aralik = g.kayitlar.length ? tarih(g.kayitlar[0].gun) + " – " + tarih(g.kayitlar[g.kayitlar.length - 1].gun) : "kayıt yok";
  el.innerHTML = "" +
    '<div class="onizleme">' +
      "<b>" + g.kayitlar.length + " kayıt</b> · " + aralik + "<br>" +
      (g.ayarlar ? g.ayarlar.brands.length + " marka · " : "") + kaynak +
      (g.atlanan ? '<br><span class="uyari-metin">' + g.atlanan + " bozuk kayıt atlandı.</span>" : "") +
      "<br>Cihazda şu an " + D.kayitlar.length + " kayıt var." +
    "</div>" +
    '<div class="row2"><button class="btn primary" type="button" data-act="ia-birlestir">Birleştir</button>' +
    '<button class="btn danger" type="button" data-act="ia-uzerine">' + (uzerineOnay ? "Onayla: tümünü değiştir" : "Üzerine yaz") + "</button></div>" +
    '<p class="hint">' + (uzerineOnay
      ? "Cihazdaki " + D.kayitlar.length + " kayıt silinecek ve yerine yedek gelecek. Onaylamak için tekrar dokun."
      : "Birleştir: cihazdaki kayıtlar kalır, yedekte olup cihazda olmayanlar eklenir. Üzerine yaz: cihazdaki her şey silinir, yerine yedek gelir.") + "</p>";
}

function hataGoster(mesaj) {
  gelenYedek = null; uzerineOnay = false;
  const hata = $("#ia-hata");
  hata.textContent = mesaj;
  hata.hidden = false;
  onizlemeCiz();
}

function yedekOku(metin) {
  const hata = $("#ia-hata");
  gelenYedek = null; uzerineOnay = false;
  try {
    gelenYedek = yedekCoz(metin);
    hata.hidden = true;
  } catch (e) {
    hata.textContent = e && e.message ? e.message : "Dosya okunamadı.";
    hata.hidden = false;
  }
  onizlemeCiz();
}

function iceAktarAc() {
  gelenYedek = null; uzerineOnay = false;
  modalAc(iceAktarHTML(), "sheet", "ice-aktar");
  modal.kapaninca = () => { gelenYedek = null; uzerineOnay = false; };
}

function uygula(mod) {
  const g = gelenYedek;
  if (!g) return;
  const r = iceAktar(g, mod);
  modalKapat();
  if (mod === "uzerine") toast("Yedek yüklendi · " + r.eklenen + " kayıt", "info");
  else toast(r.eklenen + " kayıt eklendi" + (r.eklenenMarka ? " · " + r.eklenenMarka + " marka" : ""), "info");
}

// ---------- olaylar ----------
export function ayarlarKur() {
  const sayfa = $("#ayarlar-icerik");
  sayfa.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-act]");
    if (!b || !D.hazir) return;
    const act = b.dataset.act;
    if (act === "activate") { const id = b.dataset.id; ayarGuncelle((c) => { c.active = id; }); return; }
    if (act === "edit") { markaFormuAc(b.dataset.id); return; }
    if (act === "new-brand") { markaFormuAc(null); return; }
    if (act === "warn-dec") { ayarGuncelle((c) => { c.warnAt = Math.max(0, c.warnAt - 1); }); return; }
    if (act === "warn-inc") { ayarGuncelle((c) => { c.warnAt = Math.min(5, c.warnAt + 1); }); return; }
    if (act === "plan-ac") { planFormuAc(); return; }
    if (act === "yedek-json" || act === "yedek-csv") { yedekAl(act === "yedek-json" ? "json" : "csv"); return; }
    if (act === "ice-aktar") { iceAktarAc(); return; }
    if (act === "gecmis") { gecmisAc(); }
  });
  sayfa.addEventListener("change", (ev) => {
    const t = ev.target;
    if (!D.hazir) return;
    if (t.id === "set-sound") { const v = t.checked; ayarGuncelle((c) => { c.sound = v; }); return; }
    if (t.id === "set-neden") { const v = t.checked; ayarGuncelle((c) => { c.etiketSor = v; }); return; }
    if (t.id === "set-aralik") { const v = t.checked; ayarGuncelle((c) => { c.aralik.acik = v; }); return; }
    if (t.id === "set-aralik-dk") { const m = tamSayi(t.value, 5, 480, 60); ayarGuncelle((c) => { c.aralik.dk = m; }); return; }
    if (t.id === "set-day") { const h = tamSayi(t.value, 0, 6, 0); ayarGuncelle((c) => { c.dayStart = h; }); return; }
    if (t.name === "set-tema") { const v = t.value; ayarGuncelle((c) => { c.tema = v; }); }
  });

  const kutu = $("#modal-box");
  kutu.addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (modal.gorunum === "marka-sec" && duzenlenen) {
      if (act === "ms-geri") { markaFormunaDon(null); return; }
      if (act === "ms-sec") markaFormunaDon(msListe[parseInt(b.dataset.i, 10)]);
      return;
    }
    if (modal.gorunum === "marka") {
      if (act === "back") { modalKapat(); return; }
      if (act === "bf-liste") { markaSecAc(); return; }
      if (act === "lim-dec" || act === "lim-inc") {
        duzenlenen.limit = Math.max(1, Math.min(60, duzenlenen.limit + (act === "lim-inc" ? 1 : -1)));
        $("#bf-limit").textContent = duzenlenen.limit;
        return;
      }
      if (act === "bf-del") {
        if (!duzenlenen.silOnay) { duzenlenen.silOnay = true; b.textContent = "Silmek için tekrar dokun"; return; }
        const silId = duzenlenen.id, silAd = duzenlenen.name;
        const silinen = D.cfg.brands.find((x) => x.id === silId);
        // Marka gidince fiyatsız kayıtları fiyatsız kalmasın: o ana kadar gösterilen fiyat kayda yazılır.
        if (silinen) kayitlariYaz(fiyatDamgasi(D.kayitlar, silinen, null));
        const planBagli = D.cfg.plan && D.cfg.plan.marka === silId;
        ayarGuncelle((c) => {
          c.brands = c.brands.filter((x) => x.id !== silId);
          if (c.active === silId && c.brands.length) c.active = c.brands[0].id;
        });
        toast(silAd + " silindi. Geçmiş kayıtlar duruyor." + (planBagli ? " Azaltma planı bu markaya bağlıydı; planı açıp başka markaya bağlayabilirsin." : ""), "info");
        modalKapat();
      }
      return;
    }
    if (modal.gorunum === "plan" && planTaslak) {
      if (act === "back") { modalKapat(); return; }
      if (/^pl-(bas|hedef|hafta)-(inc|dec)$/.test(act)) { planAdim(act); return; }
      if (act === "pl-kaydet") {
        const t = planTaslak, yeni = !D.cfg.plan;
        // Bağlı marka silindiyse plan şu an seçili markaya bağlanır (form bunu önceden söyler).
        const marka = planMarkasi(t) ? t.marka : etkin().id;
        ayarGuncelle((c) => { c.plan = { baslangic: t.baslangic, hedef: t.hedef, hafta: t.hafta, gun: t.gun, marka }; });
        toast(yeni ? "Plan başladı · bu hafta " + planLimiti(D.cfg.plan, bugun()) : "Plan güncellendi", "info");
        modalKapat();
        return;
      }
      if (act === "pl-bitir") {
        if (!planTaslak.bitirOnay) { planTaslak.bitirOnay = true; planFormuCiz(); return; }
        ayarGuncelle((c) => { c.plan = null; });
        toast("Plan bitti. Limitler ayarlardaki değerlere döndü.", "info");
        modalKapat();
      }
      return;
    }
    if (modal.gorunum === "ice-aktar") {
      if (act === "ia-kapat") { modalKapat(); return; }
      if (act === "ia-oku") { yedekOku($("#ia-metin").value); return; }
      if (act === "ia-birlestir") { uygula("birlestir"); return; }
      if (act === "ia-uzerine") {
        if (!uzerineOnay) { uzerineOnay = true; onizlemeCiz(); const u = $('[data-act="ia-uzerine"]'); if (u) u.focus(); return; }
        uygula("uzerine");
      }
    }
  });
  kutu.addEventListener("change", (ev) => {
    const t = ev.target;
    if (modal.gorunum === "plan" && t.id === "pl-birak" && planTaslak) {
      const p = planTaslak;
      if (t.checked) { p.oncekiHedef = p.hedef; p.hedef = 0; }
      else {
        if (p.baslangic < 2) p.baslangic = 2;
        p.hedef = Math.max(1, Math.min(p.baslangic - 1, p.oncekiHedef || Math.round(p.baslangic / 2)));
      }
      planFormuCiz();
      return;
    }
    if (modal.gorunum === "marka" && t.name === "bf-type" && duzenlenen) {
      duzenlenen.type = t.value; duzenlenen.limit = TURLER[t.value].def;
      $("#bf-limit").textContent = duzenlenen.limit;
      return;
    }
    if (modal.gorunum === "ice-aktar" && t.id === "ia-dosya") {
      const f = t.files && t.files[0];
      if (!f) return;
      if (f.size > 20 * 1024 * 1024) { hataGoster("Dosya çok büyük; bu bir Sigara Sayacı yedeği olamaz."); return; }
      f.text().then(yedekOku, () => hataGoster("Dosya okunamadı."));
      t.value = "";
    }
  });
  kutu.addEventListener("input", (ev) => {
    if (modal.gorunum === "marka-sec" && ev.target.id === "ms-q") { msFiltre(); return; }
    if (modal.gorunum !== "marka" || !duzenlenen) return;
    const id = ev.target.id;
    if (id === "bf-name") { duzenlenen.name = ev.target.value; $("#bf-err").hidden = true; return; }
    if (id === "bf-fiyat" || id === "bf-adet") {
      if (id === "bf-fiyat") duzenlenen.fiyatMetin = ev.target.value; else duzenlenen.adetMetin = ev.target.value;
      $("#bf-fiyat-err").hidden = true;
      $("#bf-fiyat-not").textContent = fiyatNotu();
    }
  });
  kutu.addEventListener("submit", (ev) => {
    if (ev.target.id === "bf") { ev.preventDefault(); if (D.hazir && duzenlenen) markaKaydet(); }
  });

  kaliciYenile();
}

/** Kalıcı depolama izni sonradan verilmiş olabilir; Ayarlar açılınca yeniden sorulur. */
export function kaliciYenile() {
  depo.kaliciMi().then((v) => { if (v !== kalici) { kalici = v; if ($("#depo-durum")) ayarlarCiz(); } });
}
