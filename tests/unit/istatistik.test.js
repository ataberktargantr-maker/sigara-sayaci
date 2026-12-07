// İstatistik hesapları. Saat dilimi package.json'da Europe/Istanbul olarak sabitlenir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { seriler, haftalik, aylik, saatDagilimi, etiketDagilimi, donemOzeti, eksenAdimi, kayitliGunler } from "../../js/core/istatistik.js";

const k = (gun, n, l = 10, ek = {}) => Array.from({ length: n }, () => Object.assign({ gun, l }, ek));
const harita = (...gunluk) => {
  const m = new Map();
  for (const es of gunluk) for (const e of es) { if (!m.has(e.gun)) m.set(e.gun, []); m.get(e.gun).push(e); }
  return m;
};
const L10 = () => 10;

test("seri: limit içindeki bitmiş günler; kaydı olmayan gün seriyi bozmaz", () => {
  const gunler = harita(
    k("2026-12-01", 12),   // aşıldı
    k("2026-12-02", 10),   // tam limit: içinde
    k("2026-12-03", 5),
    // 4 Aralık: hiç kayıt yok → sayılmaz, bozmaz
    k("2026-12-05", 3),
    k("2026-12-07", 20)    // bugün: sayılmaz
  );
  const s = seriler({ gunler, istekGunleri: new Set(["2026-12-06"]), bugun: "2026-12-07", limitGun: L10 });
  assert.equal(s.simdiki, 4);    // 2, 3, 5 Aralık ve 6 Aralık (yalnızca "içmedim")
  assert.equal(s.enUzun, 4);
});

test("seri: aşılan gün sıfırlar, en uzun seri korunur", () => {
  const gunler = harita(k("2026-12-01", 2), k("2026-12-02", 2), k("2026-12-03", 2), k("2026-12-04", 11), k("2026-12-05", 1));
  const s = seriler({ gunler, istekGunleri: new Set(), bugun: "2026-12-06", limitGun: L10 });
  assert.deepEqual(s, { simdiki: 1, enUzun: 3 });
  assert.deepEqual(seriler({ gunler: new Map(), istekGunleri: new Set(), bugun: "2026-12-06", limitGun: L10 }), { simdiki: 0, enUzun: 0 });
});

test("kayıtlı günler sigara ve 'içmedim' günlerinin birleşimi", () => {
  assert.deepEqual(kayitliGunler(harita(k("2026-12-03", 1)), new Set(["2026-12-01", "2026-12-03"])), ["2026-12-01", "2026-12-03"]);
});

test("haftalık ortalama: hafta pazartesi başlar, gelecek ve ilk kayıttan önceki günler paydaya girmez", () => {
  const gunler = harita(k("2026-12-02", 6), k("2026-12-03", 4), k("2026-12-07", 3), k("2026-12-08", 5));
  const h = haftalik(3, { gunler, bugun: "2026-12-08", ilkGun: "2026-12-02", limitGun: L10 });
  assert.deepEqual(h.map((x) => x.bas), ["2026-11-23", "2026-11-30", "2026-12-07"]);
  assert.equal(h[0].ort, null);                 // ilk kayıttan önce
  assert.equal(h[1].gunSayisi, 5);              // 2–6 Aralık
  assert.equal(h[1].toplam, 10);
  assert.equal(h[1].ort, 2);
  assert.equal(h[2].gunSayisi, 2);              // pazartesi + salı (bugün)
  assert.equal(h[2].ort, 4);
  assert.equal(h[2].limitOrt, 10);
});

test("aylık ortalama: ay sonu ve yıl geçişi", () => {
  const gunler = harita(k("2026-11-30", 3), k("2027-01-01", 6));
  const a = aylik(3, { gunler, bugun: "2027-01-02", ilkGun: "2026-11-30", limitGun: L10 });
  assert.deepEqual(a.map((x) => [x.bas, x.son]), [["2026-11-01", "2026-11-30"], ["2026-12-01", "2026-12-31"], ["2027-01-01", "2027-01-31"]]);
  assert.equal(a[0].gunSayisi, 1);
  assert.equal(a[0].ort, 3);
  assert.equal(a[1].ort, 0);
  assert.equal(a[2].gunSayisi, 2);
  assert.equal(a[2].ort, 3);
});

test("saat dağılımı yerel saate göre", () => {
  const t = (s) => new Date(s).getTime();
  const es = [
    { gun: "2026-12-05", t: t("2026-12-05T08:10:00") },
    { gun: "2026-12-05", t: t("2026-12-05T08:50:00") },
    { gun: "2026-12-05", t: t("2026-12-05T23:59:00") },
    { gun: "2026-12-05", t: t("2026-12-06T02:00:00") },   // gün başlangıcı 03:00: önceki güne sayılmış
    { gun: "2026-11-01", t: t("2026-11-01T08:00:00") }    // dönem dışı
  ];
  const d = saatDagilimi(es, "2026-12-01", "2026-12-07");
  assert.equal(d[8], 2);
  assert.equal(d[23], 1);
  assert.equal(d[2], 1);
  assert.equal(d.reduce((a, b) => a + b), 4);
});

test("etiket dağılımı çoktan aza, etiketsizler ayrı", () => {
  const es = [].concat(k("2026-12-05", 3, 10, { g: "kahve" }), k("2026-12-05", 1, 10, { g: "stres" }), k("2026-12-05", 2), k("2026-11-01", 5, 10, { g: "stres" }));
  const d = etiketDagilimi(es, "2026-12-01", "2026-12-07");
  assert.deepEqual(d.liste, [{ k: "kahve", n: 3 }, { k: "stres", n: 1 }]);
  assert.equal(d.etiketsiz, 2);
  assert.equal(d.toplam, 6);
});

test("dönem özeti: ortalama ilk kayıttan, limit içi yalnızca kaydı olan bitmiş günler", () => {
  const gunler = harita(k("2026-12-03", 4), k("2026-12-04", 12), k("2026-12-07", 2));
  const istekler = [{ gun: "2026-12-05" }, { gun: "2026-12-07" }, { gun: "2026-11-01" }];
  const o = donemOzeti(7, { gunler, istekler, bugun: "2026-12-07", ilkGun: "2026-12-03", limitGun: L10 });
  assert.equal(o.bas, "2026-12-01");
  assert.equal(o.gunSayisi, 5);          // 3–7 Aralık
  assert.equal(o.toplam, 18);
  assert.equal(o.ort, 3.6);
  assert.equal(o.kayitliBitmis, 3);      // 3, 4, 5 Aralık (6'sı kayıtsız, 7'si bugün)
  assert.equal(o.icinde, 2);             // 3 ve 5 Aralık
  assert.equal(o.istek, 2);
  const bos = donemOzeti(7, { gunler: new Map(), istekler: [], bugun: "2026-12-07", ilkGun: null, limitGun: L10 });
  assert.equal(bos.ort, null);
});

test("eksen adımı 1-2-5 dizisinden", () => {
  assert.equal(eksenAdimi(9), 5);
  assert.equal(eksenAdimi(14), 5);
  assert.equal(eksenAdimi(30), 10);
  assert.equal(eksenAdimi(2), 1);
  assert.equal(eksenAdimi(0), 1);
});
