// Limit hesabı ve gün anahtarları. Saf fonksiyonlar: DOM'a ve depoya dokunmaz, birim testleri bunları çağırır.

export const EPS = 1e-6;

export function pad(n) { return (n < 10 ? "0" : "") + n; }

/** Yerel saate göre "YYYY-AA-GG". */
export function tarihAnahtari(d) {
  return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
}

/**
 * Bir anın hangi güne sayılacağı. Yeni gün `gunBaslangici` saatinde (0–6) başlar:
 * gunBaslangici 3 ise 02:59'da içilen sigara önceki güne sayılır.
 */
export function gunAnahtari(ts, gunBaslangici = 0) {
  return tarihAnahtari(new Date(ts - (gunBaslangici || 0) * 3600000));
}

/** Anahtarı o günün öğlesine çevirir (yaz saati geçişlerinden etkilenmesin diye 12:00). */
export function anahtarTarih(k) {
  const p = k.split("-").map(Number);
  return new Date(p[0], p[1] - 1, p[2], 12);
}

/** Gün anahtarına n gün ekler (n eksi olabilir). */
export function gunEkle(gun, n) {
  const d = anahtarTarih(gun);
  d.setDate(d.getDate() + n);
  return tarihAnahtari(d);
}

/** O günün haftasının pazartesisi. */
export function haftaBasi(gun) {
  const d = anahtarTarih(gun);
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return tarihAnahtari(d);
}

/** O günün ayının ilk günü. */
export function ayBasi(gun) { return gun.slice(0, 8) + "01"; }

/** Gün anahtarını Türkçe yazar: "2026-12-10" → "10.12.2026". */
export function tarihNoktali(gun) { const p = gun.split("-"); return p[2] + "." + p[1] + "." + p[0]; }

/**
 * Bir gün anahtarı ve saat ("SS:DD") için an (ms). Yeni gün `gunBaslangici` saatinde başladığı için
 * o saatten önceki saatler takvimde ertesi güne düşer: gün başlangıcı 03:00 iken 14 Aralık'ın 01:30'u
 * aslında 15 Aralık 01:30'dur. Böylece dönen an her zaman verilen güne sayılır.
 */
export function gunSaati(gun, saat, gunBaslangici = 0) {
  const [s, d] = String(saat).split(":").map(Number);
  const t = anahtarTarih(gun);
  if (s < (gunBaslangici || 0)) t.setDate(t.getDate() + 1);
  t.setHours(s, d, 0, 0);
  return t.getTime();
}

/**
 * Gün başlangıcı değişince kayıtların gün anahtarları yeniden hesaplanır.
 * Yalnızca günü değişen kayıtların yeni hâlini döndürür (yazılması gerekenler).
 */
export function gunleriYenile(kayitlar, gunBaslangici) {
  const out = [];
  for (const e of kayitlar) {
    const g = gunAnahtari(e.t, gunBaslangici);
    if (g !== e.gun) out.push(Object.assign({}, e, { gun: g }));
  }
  return out;
}

/** Bugün dahil son n günün anahtarları, eskiden yeniye. */
export function sonNGun(n, simdi, gunBaslangici = 0) {
  const t = anahtarTarih(gunAnahtari(simdi, gunBaslangici));
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(t);
    d.setDate(t.getDate() - i);
    out.push(tarihAnahtari(d));
  }
  return out;
}

/** İki gün anahtarı arasındaki gün farkı (b - a). */
export function gunFarki(a, b) {
  return Math.round((anahtarTarih(b) - anahtarTarih(a)) / 86400000);
}

/**
 * Bir kaydın sayıldığı limit: kayıtta yazan (o anki limit), yoksa verilen L.
 * Bırakma hedefli planda limit 0 olabilir; 0 da geçerli bir değerdir.
 */
export function kayitLimiti(e, L) {
  return e && Number.isInteger(e.l) && e.l >= 0 ? e.l : L;
}

/**
 * Bir sigaranın kullandığı hak: 1/limit. Limit 0 olan günde (bırakma) tek sigara bile limiti aşar;
 * bu yüzden 2 sayılır (1'in üstü = aşıldı).
 */
export function hakPayi(l) { return l >= 1 ? 1 / l : 2; }

/**
 * Günlük hak hesabı. Her sigara kendi kaydındaki limitin 1/limit'i kadar hak kullanır;
 * kalan hak seçili markanın limiti (L) üzerinden gösterilir.
 *   kayitlar: [{l: kayıttaki limit}, ...]
 *   L: seçili markanın (o anki) limiti
 */
export function kullanim(kayitlar, L) {
  L = Math.max(0, L | 0);
  if (L === 0) {
    // Bırakma günü: hak yok; her sigara limitin üstündedir.
    const n = kayitlar.length;
    return { count: n, used: n ? 1 + n : 0, remaining: 0, over: n, pct: n ? 100 * (1 + n) : 0, mixed: false, L, durum: n ? "asildi" : "bos" };
  }
  let used = 0, mixed = false;
  for (const e of kayitlar) {
    const l = kayitLimiti(e, L);
    used += hakPayi(l);
    if (l !== L) mixed = true;
  }
  const remaining = used >= 1 - EPS ? 0 : Math.floor((1 - used) * L + EPS);
  const over = used > 1 + EPS ? Math.max(1, Math.round((used - 1) * L)) : 0;
  let durum = "bos";
  if (kayitlar.length) durum = used > 1 + EPS ? "asildi" : (used >= 1 - EPS ? "doldu" : "icinde");
  return {
    count: kayitlar.length,
    used,
    remaining,
    over,
    pct: Math.round(used * 100),
    mixed,
    L,
    durum
  };
}

/**
 * Aralık hedefi: son sigaradan bu yana en az `dk` dakika geçmesi isteniyor.
 * Hedefe kalan süreyi (ms) döndürür; hedef kapalıysa, kayıt yoksa ya da süre dolduysa 0.
 */
export function aralikKalan(sonT, dk, simdi) {
  if (!sonT || !(dk > 0)) return 0;
  return Math.max(0, sonT + dk * 60000 - simdi);
}

/** Bir günün grafikte gösterilecek "etkin limiti": kayıtların limitlerinin uyumlu ortalaması. */
export function gunLimiti(kayitlar, L) {
  if (!kayitlar.length) return L;
  let used = 0, n = 0;
  for (const e of kayitlar) {
    const l = kayitLimiti(e, L);
    if (l >= 1) { used += 1 / l; n++; }
  }
  return n ? n / used : 0;     // hepsi bırakma gününde içildiyse limit 0
}
