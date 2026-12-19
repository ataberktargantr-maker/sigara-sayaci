// Ana ekran: yanan sigara göstergesi, sayaç, + düğmesi, geri alma, son 7 gün, bugünün harcaması ve listesi.

import { D, bugun, durumu, etkin, limitOf, gunKayitlari, sonKayit, kayitEkle, kayitKaldir, kayitGuncelle, yeniId, islemYapilabilir, bildir, ayarGuncelle, aralikKalani, istekEkle, istekKaldir, istekSayisi, istekGuncelle } from "../durum.js";
import { EPS, sonNGun, anahtarTarih, gunLimiti, kayitLimiti, hakPayi } from "../core/limit.js";
import { TURLER, ornekMi } from "../core/ayarlar.js";
import { sigaraBasi, harcama } from "../core/para.js";
import { planLimiti, sonrakiAzalma, hedefGunu } from "../core/plan.js";
import { ETIKETLER, ETIKET_AD } from "../core/etiketler.js";
import { ANAHTAR, lsOku, lsYaz } from "../core/anahtarlar.js";
import { $, esc, hhmm, sure, nf1, tl, tarihBicim, kisaTarih, GUN_KISA, toast, modalAc, modalKapat, modal, bip } from "./ortak.js";
import { markaFormuAc, yedekGerekli, yedekHatirlatmaMetni, yedekErtele } from "./ayarlar.js";
import { gecmisAc } from "./gecmis.js";

let bekleyenGeriAl = null;
let neden = null;          // "Neden?" sorusunun ait olduğu kayıt: {tur: "kayit" | "istek", id}
const NEDEN_SURE = 15 * 60000;

// Açılışta içerik kaymasın diye bazı öğelerin görünürlüğü localStorage'da da tutulur;
// index.html'deki küçük betik ilk boyamadan önce bunları <html> sınıfı olarak uygular.
function ornekBayragi() { return lsOku(ANAHTAR.ORNEK) !== "0"; }
export function bayraklariYaz() {
  lsYaz(ANAHTAR.ORNEK, ornekMi(D.cfg) ? "1" : "0");
  lsYaz(ANAHTAR.PLAN, D.cfg.plan ? "1" : "0");
}

export function sayacCiz() {
  const now = Date.now(), today = bugun(), b = etkin(), s = durumu(today);

  $("#date").textContent = tarihBicim.format(anahtarTarih(today));

  // markalar
  const chips = D.cfg.brands.map((x) =>
    '<button class="chip" type="button" data-id="' + esc(x.id) + '" aria-pressed="' + (x.id === D.cfg.active) + '">' +
      esc(x.name) + '<span class="lim">' + limitOf(x, today) + '</span></button>'
  ).join("") + '<a class="chip more" href="#/ayarlar">Markalar</a>';
  const chipsEl = $("#chips");
  if (chipsEl.innerHTML !== chips) chipsEl.innerHTML = chips;
  // Depo yüklenmeden önce son bilinen durumu kullan: açılışta içerik kaymasın.
  const ornek = D.hazir ? ornekMi(D.cfg) : ornekBayragi();
  $("#seedhint").hidden = !ornek;
  document.documentElement.classList.toggle("ornek-yok", !ornek);

  // sigara göstergesi
  const cig = $("#cig"), yanan = Math.min(1, s.used);
  $("#cig-body").style.width = ((1 - yanan) * 100) + "%";
  cig.dataset.state = s.count === 0 ? "fresh" : (s.used > 1 + EPS ? "over" : (s.used >= 1 - EPS ? "done" : "lit"));
  cig.style.setProperty("--n", s.L);
  cig.classList.toggle("no-ticks", s.mixed || s.L > 30);

  // sayı
  $("#cnt").textContent = s.count;
  $("#of").textContent = s.mixed ? "%" + s.pct : "/ " + s.L;

  let ton, metin;
  if (s.L === 0 && s.count === 0) { ton = "ok"; metin = "Bugün hedef: hiç içmemek"; }
  else if (s.over > 0) { ton = "bad"; metin = "Limit aşıldı · +" + s.over; }
  else if (s.remaining === 0) { ton = "bad"; metin = "Limit doldu"; }
  else if (s.count === 0) { ton = "ok"; metin = "Bugün limit " + s.L; }
  else if (D.cfg.warnAt > 0 && s.remaining <= D.cfg.warnAt) { ton = "warn"; metin = "Son " + s.remaining + " hakkın kaldı"; }
  else { ton = "ok"; metin = s.remaining + " hakkın kaldı"; }
  const pill = $("#pill"); pill.dataset.tone = ton; pill.textContent = metin;

  const son = sonKayit();
  if (son) {
    const ms = now - son.t;
    $("#since").textContent = (ms >= 60000 ? "Son sigara " + sure(ms) + " önce" : "Son sigara az önce") + " · " + hhmm(son.t);
  } else $("#since").textContent = "Henüz kayıt yok";
  const ar = $("#aralik"), kalanMs = aralikKalani(now);
  ar.hidden = !(D.cfg.aralik.acik && son);
  if (!ar.hidden) {
    ar.dataset.tone = kalanMs > 0 ? "bekle" : "tamam";
    ar.textContent = kalanMs > 0 ? "Hedefe " + sure(kalanMs, true) + " var" : D.cfg.aralik.dk + " dk aralık tamam";
  }
  $("#mixnote").hidden = !s.mixed;
  planSatiriCiz(today);

  // düğmeler
  const add = $("#add");
  add.disabled = !islemYapilabilir();
  add.dataset.state = s.remaining === 0 ? "full" : "";
  $("#add-title").textContent = D.hazir ? "Sigara içtim" : "Yükleniyor…";
  // Tür ve limit tek parça kalsın; dar ekranda "9" tek başına alt satıra düşmesin.
  $("#add-brand").textContent = b.name + "\u00a0· " + (TURLER[b.type].label + " · limit " + s.L).replace(/ /g, "\u00a0");
  yedekBandiCiz(now);
  $("#undo").disabled = s.count === 0 || !islemYapilabilir();
  const ist = istekSayisi(today);
  $("#istek").disabled = !islemYapilabilir();
  $("#istek-say").textContent = ist ? "Bugün " + ist + " kez" : "";

  nedenCiz(now);
  grafikCiz();
  harcamaCiz(today);
  listeCiz(s);
}

/** "Neden?" sorusu: sigara kaydında "Neden içtin?", "içmedim" kaydında "İsteği ne getirdi?". */
function nedenKaydi() {
  if (!neden) return null;
  const liste = neden.tur === "istek" ? D.istekler : D.kayitlar;
  return liste.find((x) => x.id === neden.id) || null;
}

function nedenCiz(now) {
  const kutu = $("#neden");
  const e = nedenKaydi();
  const son = neden && neden.tur === "istek" ? D.istekler[D.istekler.length - 1] : sonKayit();
  // Soru yalnızca son kayıt için, etiketlenmemişse ve 15 dakika içinde gösterilir.
  if (!e || e.g || e !== son || now - e.t > NEDEN_SURE || !D.cfg.etiketSor) {
    neden = null;
    kutu.hidden = true;
    return;
  }
  const baslik = neden.tur === "istek" ? "İsteği ne getirdi?" : "Neden içtin?";
  if (kutu.hidden || kutu.dataset.tur !== neden.tur) {
    $("#neden-baslik").textContent = baslik;
    $("#neden-saat").textContent = hhmm(e.t);
    kutu.dataset.tur = neden.tur;
    kutu.hidden = false;
  }
}

/** Sayaçta harcamanın tek satırı; ayrıntısı (hafta, ay, toplam, cepte kalan) İstatistik'te. */
function harcamaCiz(today) {
  const kutu = $("#harcama-ic");
  const fiyatVar = D.cfg.brands.some((x) => x.fiyat > 0) || D.kayitlar.some((e) => typeof e.f === "number");
  let html;
  if (!fiyatVar) {
    html = '<span class="hint">Paket fiyatını yazarsan ne harcadığını görürsün.</span>' +
      '<button class="btn ince" type="button" data-act="fiyat-gir">Fiyat yaz</button>';
  } else {
    const h = harcama(D.kayitlar, D.cfg.brands, today);
    html = '<span class="harcama-satir">Bugün <b>' + tl(h.bugun) + "</b> · bu ay " + tl(h.ay) + "</span>" +
      '<a class="btn ince" href="#/istatistik">Ayrıntı</a>';
  }
  if (kutu.innerHTML !== html) kutu.innerHTML = html;
}

/** Son yedekten 30 gün geçtiyse küçük hatırlatma; kapatılırsa bir hafta gösterilmez. */
function yedekBandiCiz(now) {
  const bant = $("#yedek-bandi");
  const goster = yedekGerekli(now);
  if (goster) $("#yedek-bandi-metin").textContent = yedekHatirlatmaMetni(now);
  bant.hidden = !goster;
}

function planSatiriCiz(today) {
  const p = D.cfg.plan;
  if (D.hazir) document.documentElement.classList.toggle("plan-var", !!p);
  if (!p) return;
  const bagli = D.cfg.brands.find((x) => x.id === p.marka);
  const sonraki = sonrakiAzalma(p, today);
  const lim = planLimiti(p, today);
  $("#plan-hafta").textContent = lim === 0 ? "Bıraktın" : "Bu hafta: " + lim;
  const hedef = p.hedef === 0 ? "hedef: bırakmak" : "hedef " + p.hedef;
  $("#plan-not").textContent = (sonraki
    ? (sonraki.limit === 0 ? "Bırakma günü " + kisaTarih(sonraki.gun) : "Sonraki adım " + kisaTarih(sonraki.gun) + ": " + sonraki.limit + " · " + hedef)
    : (lim === 0 ? "Limit 0 · bırakma günü " + kisaTarih(hedefGunu(p)) : "Hedefe ulaştın")) +
    (bagli && bagli.id !== D.cfg.active ? " · " + bagli.name + " için" : "");
}

function grafikCiz() {
  const keys = sonNGun(7, Date.now(), D.cfg.dayStart), b = etkin();
  const data = keys.map((k) => {
    const es = gunKayitlari(k), L = limitOf(b, k);
    let used = 0;
    es.forEach((e) => { used += hakPayi(kayitLimiti(e, L)); });
    return { k, count: es.length, used, lim: gunLimiti(es, L) };
  });
  const max = Math.max(1, ...data.map((d) => Math.max(d.count, d.lim)));
  $("#bars").innerHTML = data.map((d, i) => {
    const bugunMu = i === 6;
    const tn = d.used > 1 + EPS ? "bad" : (d.used >= 1 - EPS ? "warn" : "ok");
    const gun = bugunMu ? "Bugün" : GUN_KISA[anahtarTarih(d.k).getDay()];
    return '<div class="bar-col' + (bugunMu ? " today" : "") + '" role="img" aria-label="' + gun + ": " + d.count + " sigara, limit " + nf1.format(d.lim) + '">' +
      '<span class="bar-val">' + (d.count || "") + "</span>" +
      '<div class="bar-area"><div class="bar" data-tone="' + tn + '" style="height:' + (d.count / max * 100) + '%"></div>' +
      ((d.count || bugunMu) ? '<div class="bar-lim" style="bottom:' + (d.lim / max * 100) + '%"></div>' : "") + "</div>" +
      '<span class="bar-day">' + gun + "</span></div>";
  }).join("");

  // ortalama: penceredeki ilk kayıtlı günden itibaren
  const ilk = D.kayitlar.length ? D.kayitlar[0].gun : null;
  const avgEl = $("#avg");
  if (!ilk) { avgEl.textContent = "Henüz veri yok"; return; }
  let from = 0;
  if (ilk > keys[0]) from = Math.max(0, keys.indexOf(ilk));
  const span = data.slice(from);
  let sum = 0, icinde = 0;
  span.forEach((d) => { sum += d.count; if (d.used <= 1 + EPS) icinde++; });
  avgEl.textContent = "Ort. " + nf1.format(sum / span.length) + "/gün · " + icinde + "/" + span.length + " gün limit içinde";
}

function listeCiz(s) {
  const es = s.entries.slice().reverse();
  const markaAdi = (id) => { const x = D.cfg.brands.find((b) => b.id === id); return x ? x.name : ""; };
  $("#log").innerHTML = es.length ? es.map((e, i) =>
    '<li><span class="t">' + hhmm(e.t) + "</span>" +
    '<span class="n"><b>' + (es.length - i) + ".</b> " + esc(e.n || markaAdi(e.b) || "Sigara") +
      (e.g ? ' <span class="etiket">' + ETIKET_AD[e.g] + "</span>" : "") + "</span>" +
    '<button class="del" type="button" data-del="' + esc(e.id) + '" aria-label="' + hhmm(e.t) + ' kaydını sil">Sil</button></li>'
  ).join("") : '<li class="empty">Henüz kayıt yok. İçtiğinde büyük turuncu düğmeye bas.</li>';
  $("#logsum").textContent = es.length ? "İlk " + hhmm(s.entries[0].t) + " · son " + hhmm(es[0].t) : "";
}

// ---------- eylemler ----------
function ekleTiklandi() {
  if (!islemYapilabilir()) return;
  const s = durumu(bugun());
  if (s.remaining === 0) { asimOnayi(s); return; }
  const kalan = aralikKalani();
  if (kalan > 0) { aralikOnayi(kalan); return; }
  ekle();
}

function aralikOnayi(kalan) {
  const son = sonKayit();
  modalAc(
    '<h2 class="lb-title" id="dlg-title">Hedefe ' + sure(kalan, true) + " var</h2>" +
    '<p class="lb-text">Aralık hedefin <b>' + D.cfg.aralik.dk + " dk</b>. Son sigara " + hhmm(son.t) +
      ", hedefe göre sonraki <b>" + hhmm(son.t + D.cfg.aralik.dk * 60000) + "</b>. Biraz daha beklemeyi dene.</p>" +
    '<div class="lb-actions"><button class="lb-btn" type="button" data-act="ok" autofocus>Bekleyeceğim</button>' +
    '<button class="lb-btn alt" type="button" data-act="force-add">Yine de ekle</button></div>',
    "labelbox", "etiket");
}

function ekle() {
  const b = etkin(), t = Date.now(), gun = bugun(), id = yeniId();
  const entry = { id, t, gun, b: b.id, n: b.name, l: limitOf(b, gun) };
  const f = sigaraBasi(b);
  if (f != null) entry.f = f;
  const once = durumu(gun);
  kayitEkle(entry);
  neden = D.cfg.etiketSor ? { tur: "kayit", id } : null;
  const sonra = durumu(gun);
  bildir();
  zipla();
  const geriAl = { label: "Geri al", fn: () => kaldir(entry, true) };
  if (once.remaining > 0 && sonra.remaining === 0) {
    bip("limit", D.cfg.sound);
    limitDoldu(sonra, entry);
  } else if (sonra.over > 0) {
    bip("limit", D.cfg.sound);
    // "Neden içtin?" sorusu açıksa bildirim ekranın üstünde çıkar; sorunun üstüne binmez.
    toast("Limit aşıldı · bugün +" + sonra.over, "bad", geriAl, !!neden);
  } else if (D.cfg.warnAt > 0 && sonra.remaining <= D.cfg.warnAt) {
    bip("warn", D.cfg.sound);
    toast("Son " + sonra.remaining + " hakkın kaldı", "warn", geriAl, !!neden);
  } else if (!neden) {
    // Sıradan kayıtta soru açıksa bildirim hiç çıkmaz; sayı ve kalan hak zaten ekranda.
    toast(hhmm(t) + " kaydedildi · " + sonra.remaining + " hakkın kaldı", "info", geriAl);
  }
}

function kaldir(entry, sessiz) {
  kayitKaldir(entry.id);
  bildir();
  if (!sessiz) {
    toast(hhmm(entry.t) + " kaydı silindi", "info", {
      label: "Geri al",
      fn: () => { kayitEkle(Object.assign({}, entry)); bildir(); zipla(); }
    });
  }
}

function sonuGeriAl() {
  if (!islemYapilabilir()) return;
  const es = gunKayitlari(bugun()), e = es[es.length - 1];
  if (e) kaldir(e, false);
}

function istekTiklandi() {
  if (!islemYapilabilir()) return;
  const e = { id: yeniId(), t: Date.now(), gun: bugun() };
  istekEkle(e);
  neden = D.cfg.etiketSor ? { tur: "istek", id: e.id } : null;
  bildir();
  const n = istekSayisi(e.gun);
  // Soru açıksa bildirim ekranın üstünde çıkar; sorunun üstüne binmez.
  toast("İçmedin · bugün " + n + ". kez direndin", "info", {
    label: "Geri al",
    fn: () => { istekKaldir(e.id); bildir(); }
  }, !!neden);
}

// ---------- ana ekran kısayolları ----------
const YAKIN_MS = 60000;   // bundan yeni bir kayıt varsa kısayol önce sorar (çift dokunma)

/** Ana ekran kısayolundan gelen işlem: "ekle" ya da "istek". */
export function kisayolCalistir(tur) {
  if (!islemYapilabilir()) return;
  const simdi = Date.now();
  if (tur === "istek") {
    const son = D.istekler[D.istekler.length - 1];
    if (son && simdi - son.t < YAKIN_MS) yakinOnayi(son.t, "istek");
    else istekTiklandi();
    return;
  }
  const son = sonKayit();
  // Limit ve aralık soruları zaten onay istiyor; bu soru yalnızca doğrudan eklenecekse çıkar.
  if (son && simdi - son.t < YAKIN_MS && durumu(bugun()).remaining > 0 && aralikKalani() === 0) {
    yakinOnayi(son.t, "ekle");
    return;
  }
  ekleTiklandi();
}

function yakinOnayi(t, tur) {
  const sn = Math.max(1, Math.round((Date.now() - t) / 1000));
  const ne = tur === "ekle" ? "Son sigarayı" : "Son “içmedim” kaydını";
  modalAc(
    '<h2 class="lb-title" id="dlg-title">Az önce eklendi</h2>' +
    '<p class="lb-text">' + ne + " <b>" + sn + " sn önce</b> (" + hhmm(t) + ") kaydettin. Bir tane daha ekleyeyim mi?</p>" +
    '<div class="lb-actions"><button class="lb-btn" type="button" data-act="ok" autofocus>Ekleme</button>' +
    '<button class="lb-btn alt" type="button" data-act="' + (tur === "ekle" ? "force-add" : "force-istek") + '">Yine de ekle</button></div>',
    "labelbox", "etiket");
}

function zipla() {
  const n = $("#cnt");
  n.classList.remove("bump"); void n.offsetWidth; n.classList.add("bump");
}

function limitDoldu(s, entry) {
  bekleyenGeriAl = entry;
  const lim = s.mixed ? "Bugünkü limitin doldu." : "Limitin " + s.L + ".";
  modalAc(
    '<h2 class="lb-title" id="dlg-title">Günlük limitine ulaştın</h2>' +
    '<p class="lb-text">Bugün <b>' + s.count + " sigara</b> içtin. " + lim + " Bundan sonraki her sigara limiti aşar.</p>" +
    '<div class="lb-actions"><button class="lb-btn" type="button" data-act="ok" autofocus>Tamam</button></div>' +
    '<button class="lb-link" type="button" data-act="undo-entry">Yanlışlıkla mı bastın? Geri al</button>',
    "labelbox", "etiket");
  modal.kapaninca = () => { bekleyenGeriAl = null; };
}

function asimOnayi(s) {
  const birakma = s.L === 0;
  const txt = birakma && s.count === 0
    ? "Azaltma planına göre bugün hiç içmeme günün."
    : s.over > 0
      ? "Bugün limitini <b>" + s.over + " sigara</b> aştın."
      : "Bugün <b>" + s.count + " sigara</b> içtin" + (s.mixed ? ", limitin doldu." : ", limitin " + s.L + ".");
  modalAc(
    '<h2 class="lb-title" id="dlg-title">' + (birakma ? "Bugün limitin 0" : "Limitin doldu") + "</h2>" +
    '<p class="lb-text">' + txt + " Bu sigara limitin üstüne yazılacak.</p>" +
    '<div class="lb-actions"><button class="lb-btn" type="button" data-act="ok" autofocus>Vazgeç</button>' +
    '<button class="lb-btn alt" type="button" data-act="force-add">Yine de ekle</button></div>',
    "labelbox", "etiket");
}

export function sayacKur() {
  $("#add").addEventListener("click", ekleTiklandi);
  $("#undo").addEventListener("click", sonuGeriAl);
  $("#istek").addEventListener("click", istekTiklandi);
  $("#chips").addEventListener("click", (ev) => {
    const b = ev.target.closest("button[data-id]");
    if (!b || !D.hazir) return;
    const id = b.dataset.id;
    if (id !== D.cfg.active) ayarGuncelle((c) => { c.active = id; });
  });
  $("#neden-secenek").innerHTML = ETIKETLER.map((x) =>
    '<button class="chip" type="button" data-etiket="' + x.k + '">' + x.ad + "</button>").join("");
  $("#neden").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-etiket], [data-neden-kapat]");
    if (!b || !neden) return;
    if (b.dataset.etiket) {
      const g = { g: b.dataset.etiket };
      const e = neden.tur === "istek" ? istekGuncelle(neden.id, g) : kayitGuncelle(neden.id, g);
      if (e) toast(hhmm(e.t) + " · " + (neden.tur === "istek" ? "içmedin · " : "neden: ") + ETIKET_AD[e.g], "info");
    }
    neden = null;
    const odak = document.activeElement && $("#neden").contains(document.activeElement);
    bildir();
    if (odak) $("#add").focus();
  });
  $("#harcama-ic").addEventListener("click", (ev) => {
    if (ev.target.closest('[data-act="fiyat-gir"]') && D.hazir) markaFormuAc(D.cfg.active);
  });
  $("#gecmis-ac").addEventListener("click", () => { if (D.hazir) gecmisAc(); });
  $("#yedek-bandi").addEventListener("click", (ev) => {
    if (ev.target.closest("[data-yedek-ertele]")) { yedekErtele(); $("#yedek-bandi").hidden = true; }
  });
  $("#log").addEventListener("click", (ev) => {
    const b = ev.target.closest("[data-del]");
    if (!b || !islemYapilabilir()) return;
    const e = gunKayitlari(bugun()).find((x) => x.id === b.dataset.del);
    if (e) kaldir(e, false);
  });
  $("#modal-box").addEventListener("click", (ev) => {
    if (modal.gorunum !== "etiket") return;
    const b = ev.target.closest("[data-act]");
    if (!b) return;
    const act = b.dataset.act;
    if (act === "ok") { modalKapat(); return; }
    if (act === "force-add") { modalKapat(); ekle(); return; }
    if (act === "force-istek") { modalKapat(); istekTiklandi(); return; }
    if (act === "undo-entry") {
      const e = bekleyenGeriAl;
      modalKapat();
      if (e) kaldir(e, true);
    }
  });
}
