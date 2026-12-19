// Harcama ve birikim hesapları.
import { test } from "node:test";
import assert from "node:assert/strict";
import { paraOku, sigaraBasi, kayitTutari, harcama, birikim, fiyatDamgasi } from "../../js/core/para.js";
import { haftaBasi, ayBasi } from "../../js/core/limit.js";

test("fiyat metni okunur (Türkçe ve noktalı yazımlar)", () => {
  assert.equal(paraOku("105"), 105);
  assert.equal(paraOku("105,50"), 105.5);
  assert.equal(paraOku("105.50"), 105.5);
  assert.equal(paraOku("1.250"), 1250);
  assert.equal(paraOku("1.250,75"), 1250.75);
  assert.equal(paraOku("1,250.75"), 1250.75);
  assert.equal(paraOku(" ₺ 95 "), 95);
  assert.equal(paraOku("95 TL"), 95);
  assert.equal(paraOku(""), null);
  assert.ok(Number.isNaN(paraOku("yüz")));
  assert.ok(Number.isNaN(paraOku("1,2,3")));
});

test("sigara başı tutar paket fiyatı / adet", () => {
  assert.equal(sigaraBasi({ fiyat: 100, adet: 20 }), 5);
  assert.equal(sigaraBasi({ fiyat: 125.5, adet: 25 }), 5.02);
  assert.equal(sigaraBasi({ fiyat: null, adet: 20 }), null);
  assert.equal(sigaraBasi(null), null);
});

test("kayıt kendi tutarını taşır; yoksa markanın şimdiki fiyatı kullanılır", () => {
  const markalar = [{ id: "a", fiyat: 120, adet: 20 }, { id: "b", fiyat: null, adet: 20 }];
  assert.equal(kayitTutari({ b: "a", f: 5 }, markalar), 5);       // fiyat sonradan değişse de kayıt değişmez
  assert.equal(kayitTutari({ b: "a" }, markalar), 6);
  assert.equal(kayitTutari({ b: "b" }, markalar), null);
  assert.equal(kayitTutari({ b: "silinmis" }, markalar), null);
});

test("hafta pazartesi, ay 1'inde başlar", () => {
  assert.equal(haftaBasi("2026-12-07"), "2026-12-07");   // pazartesi
  assert.equal(haftaBasi("2026-12-13"), "2026-12-07");   // pazar
  assert.equal(haftaBasi("2026-12-02"), "2026-11-30");   // hafta önceki aya taşar
  assert.equal(ayBasi("2026-12-13"), "2026-12-01");
});

test("bugün, bu hafta ve bu ay harcaması", () => {
  const markalar = [{ id: "a", fiyat: 100, adet: 20 }, { id: "b", fiyat: null, adet: 20 }];
  const k = [
    { gun: "2026-11-30", b: "a", f: 4 },   // geçen ay ama bu hafta (pazartesi)
    { gun: "2026-12-01", b: "a", f: 5 },
    { gun: "2026-12-02", b: "a", f: 5 },
    { gun: "2026-12-02", b: "b" },          // fiyatsız
    { gun: "2026-12-03", b: "a" }           // f yok → şimdiki fiyat (5)
  ];
  const h = harcama(k, markalar, "2026-12-02");
  assert.equal(h.bugun, 5);
  assert.equal(h.hafta, 14);
  assert.equal(h.ay, 10);
  assert.equal(h.fiyatsiz, 1);
});

test("birikim: yalnızca bitmiş, kaydı olan ve limit altında kalan günler", () => {
  const gunler = new Map([
    ["2026-12-01", [{ l: 10, f: 5 }, { l: 10, f: 5 }]],               // 8 hak kaldı × 5 TL = 40
    ["2026-12-02", Array.from({ length: 10 }, () => ({ l: 10, f: 5 }))], // tam limit: birikim yok
    ["2026-12-03", Array.from({ length: 12 }, () => ({ l: 10, f: 5 }))], // aşıldı: birikim yok
    ["2026-12-05", [{ l: 10, f: 5 }]]                                  // bugün: sayılmaz
  ]);
  const b = birikim({
    gunler, istekGunleri: new Set(["2026-12-04"]), bugun: "2026-12-05",
    limitGun: () => 10, markalar: [], varsayilanFiyat: 6
  });
  // 1 Aralık: 8 × 5 = 40; 4 Aralık: hiç içilmedi, "içmedim" kaydı var → 10 × 6 = 60
  assert.equal(Math.round(b.toplam * 100) / 100, 100);
  assert.equal(b.gun, 2);
  assert.equal(Math.round(b.buAy * 100) / 100, 100);
});

test("birikim: karışık limitli günde içilmeyen hak günün etkin limitiyle hesaplanır", () => {
  // 2 ağır (8) + 3 hafif (12): kullanılan 0,5; günün etkin limiti 5/0,5 = 10 → 5 hak × 5 TL = 25
  const es = [{ l: 8, f: 5 }, { l: 8, f: 5 }, { l: 12, f: 5 }, { l: 12, f: 5 }, { l: 12, f: 5 }];
  const b = birikim({ gunler: new Map([["2026-12-01", es]]), bugun: "2026-12-02", limitGun: () => 8, markalar: [], varsayilanFiyat: null });
  assert.equal(Math.round(b.toplam * 100) / 100, 25);
});

test("birikim: fiyat bilinmeyen günler atlanır", () => {
  const b = birikim({ gunler: new Map([["2026-12-01", [{ l: 10 }]]]), bugun: "2026-12-02", limitGun: () => 10, markalar: [], varsayilanFiyat: null });
  assert.equal(b.toplam, 0);
  assert.equal(b.gun, 0);
});

test("tüm zamanların harcaması: gelecekteki kayıtlar sayılmaz, fiyatsızlar ayrı sayılır", () => {
  const markalar = [{ id: "a", fiyat: 100, adet: 20 }, { id: "b", fiyat: null, adet: 20 }];
  const k = [
    { gun: "2026-01-10", b: "a", f: 3 },
    { gun: "2026-11-30", b: "a", f: 4 },
    { gun: "2026-10-02", b: "b" },
    { gun: "2026-12-02", b: "b" },
    { gun: "2026-12-05", b: "a", f: 5 }
  ];
  const h = harcama(k, markalar, "2026-12-02");
  assert.equal(h.toplam, 7);
  assert.equal(h.fiyatsiz, 1);
  assert.equal(h.fiyatsizToplam, 2);
});

test("fiyat damgası: fiyat değişince fiyatsız eski kayıtlar o ana kadarki fiyatla sabitlenir", () => {
  const k = [{ id: "1", b: "a" }, { id: "2", b: "a", f: 4 }, { id: "3", b: "x" }];
  // ilk kez fiyat yazılıyor: fiyatsız kayıtlar yeni fiyatla gösteriliyordu → yeni fiyat basılır
  assert.deepEqual(fiyatDamgasi(k, { id: "a", fiyat: null, adet: 20 }, { id: "a", fiyat: 100, adet: 20 }), [{ id: "1", b: "a", f: 5 }]);
  // fiyat değişiyor: eski kayıtlar eski fiyatla kalır
  assert.deepEqual(fiyatDamgasi(k, { id: "a", fiyat: 100, adet: 20 }, { id: "a", fiyat: 120, adet: 20 }), [{ id: "1", b: "a", f: 5 }]);
  // değişmediyse ya da hiç fiyat yoksa dokunulmaz
  assert.deepEqual(fiyatDamgasi(k, { id: "a", fiyat: 100, adet: 20 }, { id: "a", fiyat: 100, adet: 20 }), []);
  assert.deepEqual(fiyatDamgasi(k, { id: "a", fiyat: null, adet: 20 }, { id: "a", fiyat: null, adet: 20 }), []);
  // marka siliniyor: o ana kadar gösterilen fiyat yazılır
  assert.deepEqual(fiyatDamgasi(k, { id: "a", fiyat: 100, adet: 25 }, null), [{ id: "1", b: "a", f: 4 }]);
  // girdi değişmez
  assert.equal(k[0].f, undefined);
});

test("birikim: limiti 0 olan gün (bırakma) cepte kalan paraya sıfır olarak girmez", () => {
  const gunler = new Map([["2026-12-01", []]]);
  const b = birikim({ gunler, istekGunleri: new Set(["2026-12-01"]), bugun: "2026-12-02", limitGun: () => 0, markalar: [], varsayilanFiyat: 5 });
  assert.equal(b.gun, 0);
  assert.equal(b.toplam, 0);
});
