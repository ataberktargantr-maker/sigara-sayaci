// Kademeli azaltma planı testleri. Saat dilimi package.json'da Europe/Istanbul olarak sabitlenir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { planDuzenle, planHaftasi, planLimiti, sonrakiAzalma, hedefGunu, planAdimlari, markaLimiti } from "../../js/core/plan.js";
import { kullanim } from "../../js/core/limit.js";
import { ayarlariDuzenle } from "../../js/core/ayarlar.js";

const plan = (o) => Object.assign({ baslangic: 10, hedef: 6, hafta: 1, gun: "2026-12-07", marka: "agir" }, o);
const gunSonra = (n) => { const d = new Date(2026, 11, 7, 12); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10); };

test("ilk hafta başlangıç limiti, her hafta 1 azalır", () => {
  const p = plan();
  assert.equal(planLimiti(p, "2026-12-07"), 10);
  assert.equal(planLimiti(p, "2026-12-13"), 10);   // 6. gün hâlâ 1. hafta
  assert.equal(planLimiti(p, "2026-12-14"), 9);    // 7. gün: 2. hafta
  assert.equal(planLimiti(p, "2026-12-21"), 8);
  assert.equal(planHaftasi(p, "2026-12-20"), 1);
});

test("her N haftada 1 azalır", () => {
  const p = plan({ hafta: 2 });
  assert.equal(planLimiti(p, gunSonra(13)), 10);
  assert.equal(planLimiti(p, gunSonra(14)), 9);
  assert.equal(planLimiti(p, gunSonra(27)), 9);
  assert.equal(planLimiti(p, gunSonra(28)), 8);
});

test("hedefin altına inmez; plan başlamadan önce başlangıç limiti", () => {
  const p = plan();
  assert.equal(planLimiti(p, gunSonra(28)), 6);
  assert.equal(planLimiti(p, gunSonra(400)), 6);
  assert.equal(planLimiti(p, "2026-11-01"), 10);
});

test("yıl ve ay geçişinde hafta sayımı doğru", () => {
  const p = plan({ gun: "2026-12-28" });
  assert.equal(planLimiti(p, "2027-01-03"), 10);
  assert.equal(planLimiti(p, "2027-01-04"), 9);
  assert.equal(planLimiti(p, "2027-03-01"), 6);
});

test("sonraki azalma ve hedefe ulaşma günü", () => {
  const p = plan({ hafta: 2 });
  assert.deepEqual(sonrakiAzalma(p, "2026-12-07"), { gun: "2026-12-21", limit: 9 });
  assert.deepEqual(sonrakiAzalma(p, "2026-12-21"), { gun: "2027-01-04", limit: 8 });
  assert.equal(hedefGunu(p), "2027-02-01");               // 4 adım × 2 hafta = 56 gün
  assert.equal(planLimiti(p, "2027-01-31"), 7);
  assert.equal(planLimiti(p, "2027-02-01"), 6);
  assert.equal(sonrakiAzalma(p, "2027-02-01"), null);
});

test("plan adımları listesi", () => {
  const a = planAdimlari(plan({ baslangic: 8, hedef: 6, hafta: 2 }));
  assert.deepEqual(a.map((x) => [x.limit, x.ilkHafta, x.sonHafta, x.gun]), [
    [8, 1, 2, "2026-12-07"], [7, 3, 4, "2026-12-21"], [6, 5, null, "2027-01-04"]
  ]);
});

test("plan markası plandan, diğer markalar aynı oranla (Ağır 8 → 7 iken Hafif 12 → 11)", () => {
  const cfg = {
    brands: [{ id: "agir", limit: 8 }, { id: "hafif", limit: 12 }, { id: "ultra", limit: 1 }],
    plan: plan({ baslangic: 8, hedef: 4 })
  };
  const g = "2026-12-14";                                 // 2. hafta: 7
  assert.equal(markaLimiti(cfg, cfg.brands[0], g), 7);
  assert.equal(markaLimiti(cfg, cfg.brands[1], g), 11);    // 12 × 7/8 = 10,5 → 11
  assert.equal(markaLimiti(cfg, cfg.brands[2], gunSonra(28)), 1); // en az 1
  assert.equal(markaLimiti(cfg, cfg.brands[1], "2026-12-07"), 12);
});

test("seçili marka değişse de oran plan markasına göre kalır; plan yoksa ayar limiti", () => {
  const brands = [{ id: "agir", limit: 8 }, { id: "hafif", limit: 12 }];
  const cfg = { brands, active: "hafif", plan: plan({ baslangic: 8, hedef: 4 }) };
  assert.equal(markaLimiti(cfg, brands[1], "2026-12-21"), 9);   // 12 × 6/8
  assert.equal(markaLimiti({ brands, plan: null }, brands[1], "2026-12-21"), 12);
});

test("plan markası silinmişse oran başlangıç limitine göre", () => {
  const cfg = { brands: [{ id: "hafif", limit: 12 }], plan: plan({ baslangic: 10, hedef: 5 }) };
  assert.equal(markaLimiti(cfg, cfg.brands[0], "2026-12-14"), 11); // 12 × 9/10 = 10,8
});

test("planla limit hesabı: yeni limit tam dolar, aşım doğru sayılır", () => {
  const cfg = { brands: [{ id: "agir", limit: 8 }], plan: plan({ baslangic: 8, hedef: 4 }) };
  const L = markaLimiti(cfg, cfg.brands[0], "2026-12-21");        // 3. hafta: 6
  assert.equal(L, 6);
  const es = Array.from({ length: 6 }, () => ({ l: L }));
  assert.equal(kullanim(es, L).remaining, 0);
  assert.equal(kullanim(es, L).durum, "doldu");
  // geçen hafta (limit 7) içilenle birlikte değil: her gün kendi kayıtlarıyla
  assert.equal(kullanim(es.concat({ l: L }), L).over, 1);
});

test("bozuk plan verisi temizlenir", () => {
  assert.equal(planDuzenle(null), null);
  assert.equal(planDuzenle({ baslangic: 8, gun: "dün" }), null);
  assert.deepEqual(planDuzenle({ baslangic: 8, hedef: 12, hafta: 99, gun: "2026-12-07", marka: "a" }),
    { baslangic: 8, hedef: 7, hafta: 8, gun: "2026-12-07", marka: "a" });
  assert.equal(ayarlariDuzenle({}).plan, null);
  assert.equal(ayarlariDuzenle({ plan: plan() }).plan.baslangic, 10);
});

test("hedef bırakmak (0): son adım bırakma günü, sonra limit 0, diğer markalar da 0", () => {
  const p = planDuzenle(plan({ baslangic: 2, hedef: 0, hafta: 1 }));
  assert.equal(p.hedef, 0);
  assert.equal(planLimiti(p, "2026-12-07"), 2);
  assert.equal(planLimiti(p, "2026-12-14"), 1);
  assert.equal(planLimiti(p, "2026-12-21"), 0);
  assert.equal(planLimiti(p, "2027-03-01"), 0);
  assert.equal(hedefGunu(p), "2026-12-21");
  assert.deepEqual(sonrakiAzalma(p, "2026-12-15"), { gun: "2026-12-21", limit: 0 });
  assert.equal(sonrakiAzalma(p, "2026-12-21"), null);
  assert.deepEqual(planAdimlari(p).map((a) => a.limit), [2, 1, 0]);
  const brands = [{ id: "agir", limit: 8 }, { id: "hafif", limit: 12 }];
  assert.equal(markaLimiti({ brands, plan: p }, brands[1], "2026-12-21"), 0);
  assert.equal(markaLimiti({ brands, plan: p }, brands[1], "2026-12-14"), 2);   // 12 × 1/8 = 1,5 → 2
  // başlangıç 1, hedef 0 geçerli
  assert.equal(planDuzenle(plan({ baslangic: 1, hedef: 0 })).baslangic, 1);
  // hedef verilmezse başlangıcın bir altı
  assert.equal(planDuzenle({ baslangic: 1, gun: "2026-12-07" }).hedef, 0);
});
