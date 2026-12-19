// Uygulamanın bellekteki durumu ve veri işlemleri. Arayüz modülleri buradan okur ve yazar.

import { gunAnahtari, kullanim, aralikKalan, gunleriYenile } from "./core/limit.js";
import { ayarlariDuzenle, etkinMarka } from "./core/ayarlar.js";
import { birlestir } from "./core/yedek.js";
import { markaLimiti } from "./core/plan.js";
import * as depo from "./store.js";

export const D = {
  hazir: false,
  mod: "yukleniyor",          // yukleniyor | idb | local | bellek
  cfg: ayarlariDuzenle(null),
  cfgKayitli: false,           // ayarlar depoya hiç yazıldı mı
  kayitlar: [],                // t'ye göre sıralı
  istekler: [],
  gunler: new Map(),           // gün -> o günün kayıtları
  kayitHatasi: null            // son yazma hatası (mesaj)
};

const dinleyiciler = new Set();
export function dinle(fn) { dinleyiciler.add(fn); }
export function bildir() { dinleyiciler.forEach((fn) => { try { fn(); } catch (e) { console.error(e); } }); }

function dizinle() {
  D.kayitlar.sort((a, b) => a.t - b.t);
  const m = new Map();
  for (const e of D.kayitlar) {
    let a = m.get(e.gun);
    if (!a) { a = []; m.set(e.gun, a); }
    a.push(e);
  }
  D.gunler = m;
}

export function yukle(anlik, mod) {
  D.mod = mod;
  if (anlik.ayarlar) { D.cfg = ayarlariDuzenle(anlik.ayarlar); D.cfgKayitli = true; }
  D.kayitlar = anlik.kayitlar.slice();
  D.istekler = (anlik.istekler || []).slice();
  dizinle();
  D.hazir = true;
}

export function gunOf(ts) { return gunAnahtari(ts, D.cfg.dayStart); }
export function bugun() { return gunOf(Date.now()); }
export function gunKayitlari(gun) { return D.gunler.get(gun) || []; }
export function etkin() { return etkinMarka(D.cfg); }

/** Bir markanın o günkü limiti: azaltma planı açıksa plandan, değilse ayarlardan. */
export function limitOf(marka, gun = bugun()) { return markaLimiti(D.cfg, marka, gun); }

/** Bir günün hak durumu, seçili markanın limitine göre. */
export function durumu(gun) {
  const es = gunKayitlari(gun);
  return Object.assign(kullanim(es, limitOf(etkin(), gun)), { entries: es });
}

export function sonKayit() { return D.kayitlar.length ? D.kayitlar[D.kayitlar.length - 1] : null; }
export function islemYapilabilir() { return D.hazir; }

/** Aralık hedefine kalan süre (ms); hedef kapalıysa 0. */
export function aralikKalani(simdi = Date.now()) {
  const a = D.cfg.aralik, son = sonKayit();
  return a.acik && son ? aralikKalan(son.t, a.dk, simdi) : 0;
}

export function yeniId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

function ayarKaydet() {
  D.cfgKayitli = true;
  depo.ayarYaz(D.cfg);
}

let kaliciIstendi = false;

export function kayitEkle(e) {
  if (!D.cfgKayitli) ayarKaydet();
  // Tarayıcıdan, yer açarken verileri silmemesini iste (ilk kayıtta bir kez).
  if (!kaliciIstendi) { kaliciIstendi = true; depo.kaliciIste(); }
  D.kayitlar.push(e);
  dizinle();
  depo.kayitYaz(e);
}

/** "İstek geldi, içmedim" kayıtları: {id, t, gun, g?} */
export function istekEkle(e) {
  if (!D.cfgKayitli) ayarKaydet();
  D.istekler.push(e);
  D.istekler.sort((a, b) => a.t - b.t);
  depo.istekYaz(e);
}
export function istekKaldir(id) {
  D.istekler = D.istekler.filter((e) => e.id !== id);
  depo.istekSil(id);
}
/** "İçmedim" kaydının bir alanını değiştirir (örn. etiket). */
export function istekGuncelle(id, degisiklik) {
  const e = D.istekler.find((x) => x.id === id);
  if (!e) return null;
  Object.assign(e, degisiklik);
  depo.istekYaz(e);
  return e;
}
export function istekSayisi(gun) {
  let n = 0;
  for (const e of D.istekler) if (e.gun === gun) n++;
  return n;
}

/** Kaydın bir alanını değiştirir (örn. etiket). */
export function kayitGuncelle(id, degisiklik) {
  const e = D.kayitlar.find((x) => x.id === id);
  if (!e) return null;
  Object.assign(e, degisiklik);
  Object.keys(degisiklik).forEach((k) => { if (degisiklik[k] == null) delete e[k]; });
  depo.kayitYaz(e);
  return e;
}

/** Birden çok kaydı yerine yazar (gün ya da fiyat düzeltmesi). Kayıtlar tam hâliyle verilir. */
export function kayitlariYaz(liste) {
  if (!liste.length) return;
  const yeni = new Map(liste.map((e) => [e.id, e]));
  D.kayitlar = D.kayitlar.map((e) => yeni.get(e.id) || e);
  dizinle();
  depo.topluYaz({ kayitlar: liste }, false);
}

/** Kaydın saatini (ve gerekirse gününü) değiştirir. */
export function kayitTasi(id, t) {
  const e = D.kayitlar.find((x) => x.id === id);
  if (!e) return null;
  const yeni = Object.assign({}, e, { t, gun: gunOf(t) });
  kayitlariYaz([yeni]);
  return yeni;
}

/**
 * Gün başlangıcı değişti: kayıtların ve "içmedim" kayıtlarının günü yeni saate göre yeniden hesaplanır.
 * Yoksa gece yarısından sonra girilen bir kayıt bir anda "yarın"a düşmüş gibi görünürdü.
 */
function gunleriYenidenHesapla() {
  const k = gunleriYenile(D.kayitlar, D.cfg.dayStart);
  const i = gunleriYenile(D.istekler, D.cfg.dayStart);
  if (k.length) {
    const yeni = new Map(k.map((e) => [e.id, e]));
    D.kayitlar = D.kayitlar.map((e) => yeni.get(e.id) || e);
    dizinle();
  }
  if (i.length) {
    const yeni = new Map(i.map((e) => [e.id, e]));
    D.istekler = D.istekler.map((e) => yeni.get(e.id) || e);
  }
  if (k.length || i.length) depo.topluYaz({ kayitlar: k, istekler: i }, false);
  return k.length + i.length;
}

export function kayitKaldir(id) {
  D.kayitlar = D.kayitlar.filter((e) => e.id !== id);
  dizinle();
  depo.kayitSil(id);
}

export function ayarGuncelle(fn) {
  const eskiGun = D.cfg.dayStart;
  fn(D.cfg);
  D.cfg = ayarlariDuzenle(D.cfg);
  ayarKaydet();
  if (D.cfg.dayStart !== eskiGun) gunleriYenidenHesapla();
  bildir();
}

/** İçe aktarma. mod: "birlestir" | "uzerine". Eklenen kayıt sayısını döndürür. */
export function iceAktar(gelen, mod) {
  if (mod === "uzerine") {
    const ayarlar = gelen.ayarlar || D.cfg;
    D.cfg = ayarlariDuzenle(ayarlar);
    D.kayitlar = gelen.kayitlar.slice();
    D.istekler = gelen.istekler.slice();
    dizinle();
    D.cfgKayitli = true;
    depo.topluYaz({ ayarlar: D.cfg, kayitlar: D.kayitlar, istekler: D.istekler }, true);
    bildir();
    return { eklenen: D.kayitlar.length, eklenenMarka: 0 };
  }
  const s = birlestir({ ayarlar: D.cfg, kayitlar: D.kayitlar, istekler: D.istekler }, gelen, D.cfgKayitli);
  D.cfg = ayarlariDuzenle(s.ayarlar);
  D.kayitlar = s.kayitlar;
  D.istekler = s.istekler;
  dizinle();
  D.cfgKayitli = true;
  depo.topluYaz({ ayarlar: D.cfg, kayitlar: s.yeniKayit, istekler: s.yeniIstek }, false);
  bildir();
  return { eklenen: s.yeniKayit.length, eklenenMarka: s.eklenenMarka };
}
