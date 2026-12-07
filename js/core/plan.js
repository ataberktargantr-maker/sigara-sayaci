// Kademeli azaltma planı. Saf modül: DOM'a ve depoya dokunmaz, birim testleri bunları çağırır.
//
// Plan, kurulduğu anda seçili olan markaya bağlanır (plan.marka). O markanın limiti plandan gelir:
//   başlangıç limiti, her `hafta` haftada 1 azalır, hedefin altına inmez.
// Diğer markalar aynı oranla ölçeklenir: limit × (plan limiti / plan markasının ayarlardaki limiti).
// Örnek: Ağır 8 ile kurulan plan 7'ye inince oran 7/8 olur; Hafif 12 → 10,5 → 11.
// Seçili marka sonradan değişse de oran plan markasına göre hesaplanır.
// Haftalar planın başladığı günden sayılır (takvim haftası değil).

import { gunFarki, anahtarTarih, tarihAnahtari } from "./limit.js";

const GUN_RE = /^\d{4}-\d{2}-\d{2}$/;

function tam(v, min, max) {
  v = parseInt(v, 10);
  return isNaN(v) ? null : Math.max(min, Math.min(max, v));
}

/** Kayıtlı veriyi geçerli plana çevirir; plan yoksa ya da bozuksa null. */
export function planDuzenle(p) {
  if (!p || typeof p !== "object") return null;
  const baslangic = tam(p.baslangic, 2, 60);
  if (baslangic == null || typeof p.gun !== "string" || !GUN_RE.test(p.gun)) return null;
  const hedef = tam(p.hedef, 1, baslangic - 1);
  return {
    baslangic,
    hedef: hedef == null ? baslangic - 1 : hedef,
    hafta: tam(p.hafta, 1, 8) || 1,
    gun: p.gun,
    marka: p.marka == null ? "" : String(p.marka).slice(0, 60)
  };
}

/** Planın kaçıncı haftasındayız (0'dan başlar). Plan başlamadan önceki günler 0 sayılır. */
export function planHaftasi(plan, gun) {
  return Math.max(0, Math.floor(gunFarki(plan.gun, gun) / 7));
}

/** O gün plan markasının günlük limiti. */
export function planLimiti(plan, gun) {
  const adim = Math.floor(planHaftasi(plan, gun) / plan.hafta);
  return Math.max(plan.hedef, plan.baslangic - adim);
}

function gunEkle(gun, n) {
  const d = anahtarTarih(gun);
  d.setDate(d.getDate() + n);
  return tarihAnahtari(d);
}

/** Bir sonraki azalma: {gun, limit}; hedefe ulaşıldıysa null. */
export function sonrakiAzalma(plan, gun) {
  const simdi = planLimiti(plan, gun);
  if (simdi <= plan.hedef) return null;
  const adim = plan.baslangic - simdi + 1;
  return { gun: gunEkle(plan.gun, adim * plan.hafta * 7), limit: simdi - 1 };
}

/** Hedefe ulaşılan gün. */
export function hedefGunu(plan) {
  return gunEkle(plan.gun, (plan.baslangic - plan.hedef) * plan.hafta * 7);
}

/**
 * Planın adımları: [{limit, ilkHafta, sonHafta (son adımda null), gun}], haftalar 1'den başlar.
 */
export function planAdimlari(plan) {
  const out = [];
  for (let l = plan.baslangic, i = 0; l >= plan.hedef; l--, i++) {
    const ilk = i * plan.hafta + 1;
    out.push({ limit: l, ilkHafta: ilk, sonHafta: l === plan.hedef ? null : ilk + plan.hafta - 1, gun: gunEkle(plan.gun, i * plan.hafta * 7) });
  }
  return out;
}

/**
 * Bir markanın o günkü limiti. Plan yoksa ayarlardaki limit.
 * cfg: {brands, plan}; marka: {id, limit}
 */
export function markaLimiti(cfg, marka, gun) {
  const plan = cfg.plan;
  if (!plan) return marka.limit;
  const pl = planLimiti(plan, gun);
  if (marka.id === plan.marka) return pl;
  const bagli = cfg.brands.find((b) => b.id === plan.marka);
  const taban = bagli ? bagli.limit : plan.baslangic;   // plan markası silindiyse başlangıç limitine göre
  return Math.max(1, Math.round(marka.limit * pl / taban));
}
