// Para hesapları: paket fiyatından sigara başı tutar, bugün/hafta/ay harcaması ve
// limit altında kalınan günlerde biriken para. Saf modül: DOM'a ve depoya dokunmaz.

import { EPS, gunLimiti, haftaBasi, ayBasi, kayitLimiti, hakPayi } from "./limit.js";

/**
 * Kullanıcının yazdığı fiyatı sayıya çevirir. "105", "105,50", "1.250,50", "1250.50", "₺ 105" kabul edilir.
 * Boşsa null, okunamıyorsa NaN döner.
 */
export function paraOku(metin) {
  let s = String(metin == null ? "" : metin).replace(/[\s ₺]|TL/gi, "");
  if (!s) return null;
  if (!/^\d[\d.,]*$/.test(s)) return NaN;
  const nokta = s.lastIndexOf("."), virgul = s.lastIndexOf(",");
  if (nokta >= 0 && virgul >= 0) {
    // İkisi de varsa sonda olan ondalık ayırıcıdır.
    const ondalik = nokta > virgul ? "." : ",";
    const binlik = ondalik === "." ? "," : ".";
    s = s.split(binlik).join("").replace(ondalik, ".");
  } else if (virgul >= 0) {
    if (s.indexOf(",") !== virgul) return NaN;
    s = s.replace(",", ".");
  } else if (nokta >= 0 && /^\d{1,3}(\.\d{3})+$/.test(s)) {
    s = s.split(".").join("");      // 1.250 → 1250 (binlik ayırıcı)
  }
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

/** Bir markanın sigara başı tutarı (TL) ya da fiyat girilmemişse null. */
export function sigaraBasi(marka) {
  if (!marka || !(marka.fiyat > 0)) return null;
  return Math.round(marka.fiyat / Math.max(1, marka.adet || 20) * 10000) / 10000;
}

/**
 * Bir kaydın tutarı. Kayıt, içildiği andaki fiyatı (f) taşır; fiyat sonradan değişse de eski kayıt değişmez.
 * Fiyatı olmayan eski kayıtlar için markanın şimdiki fiyatı kullanılır. Bu kayıtlara, markanın fiyatı ilk kez
 * yazılınca ya da değişince fiyat damgalanır (bkz. fiyatDamgasi); sonraki değişiklikler onları etkilemez.
 */
export function kayitTutari(e, markalar) {
  if (e && typeof e.f === "number" && e.f >= 0) return e.f;
  const m = e && markalar ? markalar.find((b) => b.id === e.b) : null;
  return sigaraBasi(m);
}


/**
 * Markanın fiyatı değişirken (ya da marka silinirken) o markanın fiyatsız kayıtlarına basılacak fiyat.
 * Bu kayıtlar o ana kadar markanın eski fiyatıyla gösterildi; eski fiyat yoksa (fiyat ilk kez yazılıyor)
 * yeni fiyat kullanılır. Değişen kayıtların yeni hâlini döndürür.
 *   eski, yeni: {id, fiyat, adet} (yeni null: marka siliniyor)
 */
export function fiyatDamgasi(kayitlar, eski, yeni) {
  const eskiF = sigaraBasi(eski), yeniF = yeni ? sigaraBasi(yeni) : null;
  if (yeni && eskiF === yeniF) return [];
  const f = eskiF != null ? eskiF : yeniF;
  if (f == null) return [];
  const out = [];
  for (const e of kayitlar) {
    if (e.b === eski.id && !(typeof e.f === "number" && e.f >= 0)) out.push(Object.assign({}, e, { f }));
  }
  return out;
}

/**
 * Bugün, bu hafta (pazartesiden beri), bu ay ve tüm zamanlarda harcanan para.
 * fiyatsiz: bu ay fiyatı bilinmediği için hesaba katılamayan sigara sayısı; fiyatsizToplam: tüm zamanlarda.
 */
export function harcama(kayitlar, markalar, bugun) {
  const hb = haftaBasi(bugun), ab = ayBasi(bugun);
  const out = { bugun: 0, hafta: 0, ay: 0, toplam: 0, fiyatsiz: 0, fiyatsizToplam: 0 };
  for (const e of kayitlar) {
    if (e.gun > bugun) continue;
    const f = kayitTutari(e, markalar);
    if (f == null) { out.fiyatsizToplam++; if (e.gun >= ab) out.fiyatsiz++; continue; }
    out.toplam += f;
    if (e.gun === bugun) out.bugun += f;
    if (e.gun >= hb) out.hafta += f;
    if (e.gun >= ab) out.ay += f;
  }
  return out;
}

/**
 * Limit altında kalınan günlerde biriken para: içilmeyen hak × o günün sigara başı ortalama tutarı.
 * Yalnızca bitmiş ve kaydı olan günler sayılır (en az bir sigara ya da "içmedim" kaydı).
 *   gunler: Map(gün -> o günün kayıtları)
 *   istekGunleri: "içmedim" kaydı olan günler (Set)
 *   limitGun(gün): o gün için seçili markanın limiti (kayıt yoksa kullanılır)
 *   varsayilanFiyat: o gün kayıtta fiyat yoksa kullanılacak sigara başı tutar (seçili marka)
 */
export function birikim({ gunler, istekGunleri, bugun, limitGun, markalar, varsayilanFiyat }) {
  const ab = ayBasi(bugun);
  const tum = new Set(gunler.keys());
  if (istekGunleri) istekGunleri.forEach((g) => tum.add(g));
  const out = { toplam: 0, buAy: 0, gun: 0 };
  for (const gun of tum) {
    if (gun >= bugun) continue;
    const es = gunler.get(gun) || [];
    const L = limitGun(gun);
    let used = 0, fToplam = 0, fSay = 0;
    for (const e of es) {
      used += hakPayi(kayitLimiti(e, L));
      const f = kayitTutari(e, markalar);
      if (f != null) { fToplam += f; fSay++; }
    }
    if (used >= 1 - EPS) continue;
    const fiyat = fSay ? fToplam / fSay : varsayilanFiyat;
    if (!(fiyat > 0)) continue;
    const tl = (1 - used) * gunLimiti(es, L) * fiyat;
    if (!(tl > 0)) continue;     // limiti 0 olan gün (bırakma): içilmeyen hak yok
    out.toplam += tl;
    out.gun++;
    if (gun >= ab) out.buAy += tl;
  }
  return out;
}
