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
 * Günlük hak hesabı. Her sigara kendi kaydındaki limitin 1/limit'i kadar hak kullanır;
 * kalan hak seçili markanın limiti (L) üzerinden gösterilir.
 *   kayitlar: [{l: kayıttaki limit}, ...]
 *   L: seçili markanın (o anki) limiti
 */
export function kullanim(kayitlar, L) {
  L = Math.max(1, L | 0);
  let used = 0, mixed = false;
  for (const e of kayitlar) {
    const l = Math.max(1, (e && e.l) || L);
    used += 1 / l;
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
  let used = 0;
  for (const e of kayitlar) used += 1 / Math.max(1, (e && e.l) || L);
  return kayitlar.length / used;
}
