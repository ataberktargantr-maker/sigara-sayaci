// İstatistik hesapları: seriler, haftalık/aylık ortalamalar, saat dağılımı, etiketler, dönem özeti.
// Saf modül: DOM'a ve depoya dokunmaz.
//
// "Kaydı olan gün": en az bir sigara ya da "içmedim" kaydı bulunan gün. Hiç kaydı olmayan günler
// (uygulama hiç açılmamış olabilir) seriyi bozmaz, ortalamalara ve "limit içinde" sayısına girmez.

import { EPS, anahtarTarih, tarihAnahtari, gunLimiti } from "./limit.js";
import { haftaBasi, ayBasi } from "./para.js";

function gunEkle(gun, n) {
  const d = anahtarTarih(gun);
  d.setDate(d.getDate() + n);
  return tarihAnahtari(d);
}

/** Bir günün kullandığı hak oranı (1 = tam limit). */
export function gunKullanim(es, L) {
  let used = 0;
  for (const e of es) used += 1 / Math.max(1, e.l || L);
  return used;
}

/** Kaydı olan günler, eskiden yeniye. */
export function kayitliGunler(gunler, istekGunleri) {
  const s = new Set(gunler.keys());
  if (istekGunleri) istekGunleri.forEach((g) => s.add(g));
  return Array.from(s).sort();
}

/**
 * Limit içinde geçen gün serisi. Yalnızca bitmiş günler (bugünden önce) sayılır; tam limit "içinde" sayılır.
 * { simdiki, enUzun }
 */
export function seriler({ gunler, istekGunleri, bugun, limitGun }) {
  const gunlerSirali = kayitliGunler(gunler, istekGunleri).filter((g) => g < bugun);
  let enUzun = 0, akan = 0;
  for (const g of gunlerSirali) {
    const icinde = gunKullanim(gunler.get(g) || [], limitGun(g)) <= 1 + EPS;
    akan = icinde ? akan + 1 : 0;
    if (akan > enUzun) enUzun = akan;
  }
  return { simdiki: akan, enUzun };
}

/**
 * Dönem dilimleri (hafta ya da ay) için günlük ortalama. Dönemin bugünden sonraki ve
 * ilk kayıttan önceki günleri paydaya girmez.
 * Dönen: [{bas, son, gunSayisi, toplam, ort (null: veri yok), limitOrt}]
 */
function donemler(baslar, sonu, { gunler, bugun, ilkGun, limitGun }) {
  return baslar.map((bas, i) => {
    const son = i + 1 < baslar.length ? gunEkle(baslar[i + 1], -1) : sonu(bas);
    let gunSayisi = 0, toplam = 0, limitToplam = 0;
    if (ilkGun) {
      for (let g = bas > ilkGun ? bas : ilkGun; g <= son && g <= bugun; g = gunEkle(g, 1)) {
        const es = gunler.get(g) || [];
        gunSayisi++;
        toplam += es.length;
        limitToplam += gunLimiti(es, limitGun(g));
      }
    }
    return { bas, son, gunSayisi, toplam, ort: gunSayisi ? toplam / gunSayisi : null, limitOrt: gunSayisi ? limitToplam / gunSayisi : null };
  });
}

/** Son n hafta (pazartesiden pazara), bu hafta dahil. */
export function haftalik(n, ctx) {
  const buHafta = haftaBasi(ctx.bugun);
  const baslar = [];
  for (let i = n - 1; i >= 0; i--) baslar.push(gunEkle(buHafta, -7 * i));
  return donemler(baslar, (bas) => gunEkle(bas, 6), ctx);
}

/** Son n ay, bu ay dahil. */
export function aylik(n, ctx) {
  const d = anahtarTarih(ayBasi(ctx.bugun));
  const baslar = [];
  for (let i = n - 1; i >= 0; i--) {
    const x = new Date(d.getFullYear(), d.getMonth() - i, 1, 12);
    baslar.push(tarihAnahtari(x));
  }
  return donemler(baslar, (bas) => {
    const x = anahtarTarih(bas);
    return tarihAnahtari(new Date(x.getFullYear(), x.getMonth() + 1, 0, 12));
  }, ctx);
}

/** Kayıtların saatlere göre sayısı (0–23), [bas, son] günleri arasında. Saat, sigaranın içildiği yerel saattir. */
export function saatDagilimi(kayitlar, bas, son) {
  const out = new Array(24).fill(0);
  for (const e of kayitlar) if (e.gun >= bas && e.gun <= son) out[new Date(e.t).getHours()]++;
  return out;
}

/** Etiketlerin sayısı, çoktan aza. { liste: [{k, n}], etiketsiz, toplam } */
export function etiketDagilimi(kayitlar, bas, son) {
  const say = new Map();
  let etiketsiz = 0, toplam = 0;
  for (const e of kayitlar) {
    if (e.gun < bas || e.gun > son) continue;
    toplam++;
    if (e.g) say.set(e.g, (say.get(e.g) || 0) + 1); else etiketsiz++;
  }
  const liste = Array.from(say, ([k, n]) => ({ k, n })).sort((a, b) => b.n - a.n || (a.k < b.k ? -1 : 1));
  return { liste, etiketsiz, toplam };
}

/**
 * Son `n` günün özeti (bugün dahil): toplam, günlük ortalama, limit içinde kalan gün, direnilen istek.
 * Ortalama, ilk kayıttan bu yana geçen günlere bölünür; "limit içinde" yalnızca kaydı olan bitmiş günleri sayar.
 */
export function donemOzeti(n, { gunler, istekler, bugun, ilkGun, limitGun }) {
  const bas = gunEkle(bugun, -(n - 1));
  const istekGunleri = new Set(istekler.map((e) => e.gun));
  let toplam = 0, gunSayisi = 0, icinde = 0, kayitliBitmis = 0, istek = 0;
  for (const e of istekler) if (e.gun >= bas && e.gun <= bugun) istek++;
  if (ilkGun) {
    for (let g = bas > ilkGun ? bas : ilkGun; g <= bugun; g = gunEkle(g, 1)) {
      const es = gunler.get(g) || [];
      gunSayisi++;
      toplam += es.length;
      if (g < bugun && (es.length || istekGunleri.has(g))) {
        kayitliBitmis++;
        if (gunKullanim(es, limitGun(g)) <= 1 + EPS) icinde++;
      }
    }
  }
  return { bas, son: bugun, toplam, gunSayisi, ort: gunSayisi ? toplam / gunSayisi : null, icinde, kayitliBitmis, istek };
}

/** Eksen için yuvarlak adım: en çok `adet` çizgi olacak şekilde 1-2-5 × 10^k. */
export function eksenAdimi(max, adet = 3) {
  if (!(max > 0)) return 1;
  const ham = max / adet;
  const us = Math.pow(10, Math.floor(Math.log10(ham)));
  for (const c of [1, 2, 5, 10]) if (c * us >= ham) return Math.max(c * us, 1);
  return 10 * us;
}
