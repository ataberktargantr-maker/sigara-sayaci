// Limit hesabı testleri. Saat dilimi package.json'da Europe/Istanbul olarak sabitlenir.
import { test } from "node:test";
import assert from "node:assert/strict";
import { kullanim, gunAnahtari, sonNGun, gunLimiti, gunFarki, aralikKalan } from "../../js/core/limit.js";

const k = (l, n = 1) => Array.from({ length: n }, () => ({ l }));

test("tek marka: kalan hak limitten içilen kadar azalır", () => {
  const s0 = kullanim([], 8);
  assert.equal(s0.remaining, 8);
  assert.equal(s0.durum, "bos");
  const s = kullanim(k(8, 3), 8);
  assert.equal(s.count, 3);
  assert.equal(s.remaining, 5);
  assert.equal(s.over, 0);
  assert.equal(s.mixed, false);
  assert.equal(s.durum, "icinde");
});

test("karışık marka: her sigara kendi limitinin 1/limit'i kadar sayılır", () => {
  // 2 ağır (8) + 3 hafif (12) = 2/8 + 3/12 = 0,5 hak kullanıldı
  const es = k(8, 2).concat(k(12, 3));
  const hafifSecili = kullanim(es, 12);
  assert.equal(hafifSecili.mixed, true);
  assert.equal(hafifSecili.remaining, 6);   // 0,5 × 12
  assert.equal(hafifSecili.pct, 50);
  const agirSecili = kullanim(es, 8);
  assert.equal(agirSecili.remaining, 4);    // 0,5 × 8
});

test("karışık marka: kalan hak aşağı yuvarlanır (yarım sigara hak sayılmaz)", () => {
  // 1 ağır (8) = 0,125 kullanıldı; hafif seçiliyken 0,875 × 12 = 10,5 → 10
  assert.equal(kullanim(k(8, 1), 12).remaining, 10);
});

test("limitin tam dolması: kalan 0, aşım 0, kayan nokta hatası yok", () => {
  for (const L of [7, 8, 10, 12, 13, 14, 30]) {
    const s = kullanim(k(L, L), L);
    assert.equal(s.remaining, 0, "L=" + L);
    assert.equal(s.over, 0, "L=" + L);
    assert.equal(s.durum, "doldu", "L=" + L);
  }
  // karışık ama toplam tam 1: 4 ağır (8) + 6 hafif (12) = 0,5 + 0,5
  const s = kullanim(k(8, 4).concat(k(12, 6)), 12);
  assert.equal(s.remaining, 0);
  assert.equal(s.over, 0);
  assert.equal(s.durum, "doldu");
});

test("limitin aşılması: aşım seçili markanın limitiyle sigara sayısına çevrilir", () => {
  const s = kullanim(k(8, 9), 8);
  assert.equal(s.remaining, 0);
  assert.equal(s.over, 1);
  assert.equal(s.durum, "asildi");
  assert.equal(kullanim(k(8, 11), 8).over, 3);
  // karışık: 8 ağır (limit doldu) + 1 hafif = 1 + 1/12; hafif seçili → +1
  const m = kullanim(k(8, 8).concat(k(12, 1)), 12);
  assert.equal(m.over, 1);
  // çok küçük aşım bile en az 1 gösterilir: 8 ağır + 1 ultra (14), ağır seçili → (1/14)×8 ≈ 0,57 → 1
  assert.equal(kullanim(k(8, 8).concat(k(14, 1)), 8).over, 1);
});

test("eski kayıtta limit yoksa seçili markanın limiti kullanılır", () => {
  assert.equal(kullanim([{}, {}], 10).remaining, 8);
});

test("yeni gün başlangıç saati: gece yarısından sonrası önceki güne sayılır", () => {
  const t = (d, h, m) => new Date(2026, 11, d, h, m).getTime();
  assert.equal(gunAnahtari(t(6, 2, 30), 0), "2026-12-06");
  assert.equal(gunAnahtari(t(6, 2, 30), 3), "2026-12-05");
  assert.equal(gunAnahtari(t(6, 2, 59), 3), "2026-12-05");
  assert.equal(gunAnahtari(t(6, 3, 0), 3), "2026-12-06");
  assert.equal(gunAnahtari(t(6, 5, 59), 6), "2026-12-05");
  assert.equal(gunAnahtari(t(6, 6, 0), 6), "2026-12-06");
  // ay ve yıl dönümü
  assert.equal(gunAnahtari(new Date(2027, 0, 1, 1, 0).getTime(), 2), "2026-12-31");
  assert.equal(gunAnahtari(new Date(2027, 2, 1, 0, 30).getTime(), 1), "2027-02-28");
});

test("son 7 gün, gün başlangıç saatine göre kayar", () => {
  const simdi = new Date(2026, 11, 6, 1, 0).getTime();
  assert.deepEqual(sonNGun(3, simdi, 0), ["2026-12-04", "2026-12-05", "2026-12-06"]);
  assert.deepEqual(sonNGun(3, simdi, 2), ["2026-12-03", "2026-12-04", "2026-12-05"]);
  assert.equal(gunFarki("2026-12-01", "2026-12-08"), 7);
});

test("grafikteki gün limiti: kayıtların limitlerinin uyumlu ortalaması", () => {
  assert.equal(gunLimiti([], 9), 9);
  assert.equal(gunLimiti(k(8, 3), 12), 8);
  // 1 ağır (8) + 1 hafif (12): 2 / (1/8 + 1/12) = 9,6
  assert.ok(Math.abs(gunLimiti(k(8, 1).concat(k(12, 1)), 10) - 9.6) < 1e-9);
});

test("aralık hedefi: son sigaradan bu yana kalan süre", () => {
  const t0 = Date.UTC(2026, 11, 7, 10, 0);
  assert.equal(aralikKalan(t0, 60, t0 + 42 * 60000), 18 * 60000);  // "Hedefe 18 dk var"
  assert.equal(aralikKalan(t0, 60, t0 + 60 * 60000), 0);
  assert.equal(aralikKalan(t0, 60, t0 + 90 * 60000), 0);
  assert.equal(aralikKalan(null, 60, t0), 0);                       // hiç kayıt yok
  // gece yarısını geçse de son sigaradan sayılır
  const gece = new Date(2026, 11, 6, 23, 50).getTime();
  assert.equal(aralikKalan(gece, 30, new Date(2026, 11, 7, 0, 5).getTime()), 15 * 60000);
});

// ---------- gün yardımcıları, gün başlangıcı değişince yeniden hesap, bırakma günü (limit 0) ----------
import { gunEkle, haftaBasi, ayBasi, tarihNoktali, gunSaati, gunleriYenile, kayitLimiti } from "../../js/core/limit.js";

test("gün ekleme, hafta ve ay başı, Türkçe tarih", () => {
  assert.equal(gunEkle("2026-12-31", 1), "2027-01-01");
  assert.equal(gunEkle("2026-03-01", -1), "2026-02-28");
  assert.equal(haftaBasi("2026-12-20"), "2026-12-14");     // pazar → pazartesi
  assert.equal(haftaBasi("2026-12-14"), "2026-12-14");
  assert.equal(ayBasi("2026-12-20"), "2026-12-01");
  assert.equal(tarihNoktali("2026-12-05"), "05.12.2026");
});

test("gün ve saatten an: gün başlangıcından önceki saat takvimde ertesi güne düşer", () => {
  const t = gunSaati("2026-12-14", "01:30", 3);
  assert.equal(new Date(t).getDate(), 15);
  assert.equal(gunAnahtari(t, 3), "2026-12-14");
  const u = gunSaati("2026-12-14", "14:05", 3);
  assert.equal(new Date(u).getDate(), 14);
  assert.equal(new Date(u).getHours(), 14);
  assert.equal(new Date(u).getMinutes(), 5);
  assert.equal(gunAnahtari(gunSaati("2026-12-14", "00:10", 0), 0), "2026-12-14");
});

test("gün başlangıcı değişince yalnızca günü değişen kayıtlar döner", () => {
  const gece = new Date(2026, 11, 15, 1, 30).getTime();     // 15 Aralık 01:30
  const ogle = new Date(2026, 11, 15, 13, 0).getTime();
  const kayitlar = [{ id: "a", t: gece, gun: "2026-12-15" }, { id: "b", t: ogle, gun: "2026-12-15" }];
  const d = gunleriYenile(kayitlar, 3);
  assert.deepEqual(d.map((e) => [e.id, e.gun]), [["a", "2026-12-14"]]);
  assert.equal(kayitlar[0].gun, "2026-12-15");                // girdi değişmez
  assert.deepEqual(gunleriYenile(kayitlar, 0), []);
});

test("limit 0 (bırakma günü): hak yok, her sigara aşım", () => {
  const bos = kullanim([], 0);
  assert.equal(bos.remaining, 0);
  assert.equal(bos.over, 0);
  assert.equal(bos.durum, "bos");
  const bir = kullanim([{ l: 0 }], 0);
  assert.equal(bir.over, 1);
  assert.equal(bir.durum, "asildi");
  assert.equal(kullanim([{ l: 0 }, {}], 0).over, 2);
  // limiti 0 olan kayıt, limitli bir günde de tek başına limiti aşar
  assert.equal(kullanim([{ l: 0 }], 8).durum, "asildi");
  assert.equal(kayitLimiti({ l: 0 }, 8), 0);
  assert.equal(kayitLimiti({}, 8), 8);
  assert.equal(gunLimiti([], 0), 0);
  assert.equal(gunLimiti([{ l: 0 }], 0), 0);
  assert.equal(gunLimiti([{ l: 0 }, { l: 4 }], 4), 4);
});
