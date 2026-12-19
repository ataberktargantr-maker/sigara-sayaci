// Yedek biçimi testleri: eski yedekler her zaman içe aktarılabilmeli.
// tests/fixtures altındaki her şema örneği kalıcıdır; yeni şema eklenince eskileri silinmez.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { yedekCoz, yedekOlustur, birlestir, SEMA, YedekHatasi } from "../../js/core/yedek.js";
import { ayarlariDuzenle } from "../../js/core/ayarlar.js";

const oku = (ad) => readFileSync(new URL("../fixtures/" + ad, import.meta.url), "utf8");

test("şema 0 (eski tarayıcı sürümü, localStorage biçimi) güncel şemaya aktarılır", () => {
  const g = yedekCoz(oku("sema-0-localstorage.json"));
  assert.equal(g.kaynakSema, 0);
  assert.equal(g.kayitlar.length, 3);              // a3 silinmiş (null), b2 bozuk
  assert.equal(g.atlanan, 1);                      // yalnızca bozuk olan sayılır
  assert.deepEqual(g.kayitlar.map((e) => e.id), ["a1", "a2", "b1"]);
  assert.equal(g.kayitlar[0].gun, "2026-11-30");
  assert.equal(g.kayitlar[0].l, 8);
  assert.equal(g.ayarlar.active, "btest1");
  assert.equal(g.ayarlar.warnAt, 3);
  assert.equal(g.ayarlar.dayStart, 4);
  assert.equal(g.ayarlar.sound, false);
  assert.equal(g.ayarlar.tema, "sistem");           // eski sürümde yoktu, varsayılan
  assert.equal(g.ayarlar.v, undefined);
});

test("şema 0 (eski sürümün veritabanı belgeleri) güncel şemaya aktarılır", () => {
  const g = yedekCoz(oku("sema-0-artifact.json"));
  assert.equal(g.kaynakSema, 0);
  assert.deepEqual(g.kayitlar.map((e) => [e.id, e.gun]), [["c1", "2026-12-02"], ["c2", "2026-12-02"], ["c3", "2026-12-03"]]);
  assert.equal(g.kayitlar[2].l, undefined);         // limit yoksa hesapta seçili markanınki kullanılır
  assert.equal(g.ayarlar.brands[0].name, "Deneme Orta");
});

test("yalnızca gün belgelerinden oluşan liste de okunur", () => {
  const o = JSON.parse(oku("sema-0-artifact.json")).days;
  const g = yedekCoz(JSON.stringify(o));
  assert.equal(g.kayitlar.length, 3);
  assert.equal(g.ayarlar, null);
});

test("şema 1 yedeği okunur", () => {
  const g = yedekCoz(oku("sema-1.json"));
  assert.equal(g.kaynakSema, 1);
  assert.equal(g.kayitlar.length, 2);
  assert.equal(g.ayarlar.tema, "koyu");
  assert.equal(g.ayarlar.dayStart, 2);
});

test("şema 1 yedeğindeki markalara fiyat/adet varsayılanları eklenir", () => {
  const g = yedekCoz(oku("sema-1.json"));
  assert.equal(g.ayarlar.brands[0].fiyat, null);
  assert.equal(g.ayarlar.brands[0].adet, 20);
  assert.equal(g.kayitlar[0].f, undefined);
});

test("şema 2 yedeği okunur: sigara başı tutar ve fiyatlar korunur", () => {
  const g = yedekCoz(oku("sema-2.json"));
  assert.equal(g.kaynakSema, 2);
  assert.deepEqual(g.kayitlar.map((e) => e.f), [5, 5.02, undefined]);
  assert.deepEqual(g.kayitlar.map((e) => e.g), ["kahve", "stres", undefined]);
  assert.equal(g.ayarlar.brands[1].fiyat, 125.5);
  assert.equal(g.ayarlar.brands[1].adet, 25);
  assert.equal(g.istekler.length, 1);
  // geri yazılıp okununca aynı kalır
  const y = yedekOlustur({ ayarlar: g.ayarlar, kayitlar: g.kayitlar, istekler: g.istekler });
  const geri = yedekCoz(JSON.stringify(y));
  assert.deepEqual(geri.kayitlar, g.kayitlar);
  assert.deepEqual(geri.ayarlar, g.ayarlar);
});

test("şema 3 yedeği okunur: 'içmedim' nedeni ve bırakma günü (limit 0) korunur", () => {
  const g = yedekCoz(oku("sema-3.json"));
  assert.equal(g.kaynakSema, 3);
  assert.deepEqual(g.istekler.map((e) => e.g), ["stres", undefined]);
  assert.equal(g.kayitlar[1].l, 0);
  assert.equal(g.ayarlar.plan.hedef, 0);
  const geri = yedekCoz(JSON.stringify(yedekOlustur(g)));
  assert.deepEqual(geri.istekler, g.istekler);
  assert.deepEqual(geri.kayitlar, g.kayitlar);
});

test("eski şemadaki 'içmedim' kaydına bilinmeyen etiket yazılmaz", () => {
  const g = yedekCoz(JSON.stringify({ uygulama: "sigara-sayaci", sema: 2, kayitlar: [], istekler: [{ id: "i", t: 1796542200000, gun: "2026-12-06", g: "yok" }] }));
  assert.equal(g.istekler[0].g, undefined);
});

test("her şema örneği (fixture) güncel şemaya yükselir", () => {
  for (const ad of ["sema-0-localstorage.json", "sema-0-artifact.json", "sema-1.json", "sema-2.json", "sema-3.json"]) {
    const g = yedekCoz(oku(ad));
    assert.ok(g.kayitlar.length > 0, ad);
    assert.ok(g.ayarlar && g.ayarlar.brands.length > 0, ad);
  }
});

test("dışa aktarılan yedek aynen geri okunur", () => {
  const g = yedekCoz(oku("sema-0-localstorage.json"));
  const y = yedekOlustur({ ayarlar: g.ayarlar, kayitlar: g.kayitlar, istekler: [] }, new Date("2026-12-06T12:00:00Z"));
  assert.equal(y.sema, SEMA);
  assert.equal(y.uygulama, "sigara-sayaci");
  const geri = yedekCoz(JSON.stringify(y));
  assert.deepEqual(geri.kayitlar, g.kayitlar);
  assert.deepEqual(geri.ayarlar, g.ayarlar);
  assert.equal(geri.olusturma, "2026-12-06T12:00:00.000Z");
});

test("BOM'lu dosya okunur", () => {
  assert.equal(yedekCoz("\uFEFF" + oku("sema-1.json")).kayitlar.length, 2);
});

test("hatalı dosyalar anlaşılır mesajla reddedilir", () => {
  assert.throws(() => yedekCoz(""), YedekHatasi);
  assert.throws(() => yedekCoz("merhaba"), /JSON/);
  assert.throws(() => yedekCoz("{\"a\":1}"), /tanınmadı/);
  assert.throws(() => yedekCoz("{\"uygulama\":\"baska\",\"sema\":1}"), /başka bir uygulama/);
  assert.throws(() => yedekCoz(JSON.stringify({ uygulama: "sigara-sayaci", sema: SEMA + 1 })), /daha yeni/);
});

test("bozuk alanlar temizlenir, uzun adlar kısaltılır", () => {
  const g = yedekCoz(JSON.stringify({
    uygulama: "sigara-sayaci", sema: 1,
    ayarlar: { brands: [{ id: "x", name: "A".repeat(100), type: "yok", limit: 999, fiyat: "abc", adet: 0 }], warnAt: 99, dayStart: -3 },
    kayitlar: [
      { id: "1", t: 1796371200000, gun: "2026-12-04", l: -1 },
      { id: "2", t: 1796371200000, gun: "04.12.2026" },
      { id: "3", t: 1796371200001, gun: "2026-12-04", f: -2, g: "bilinmeyen" },
      { t: 1796371200000, gun: "2026-12-04" }
    ]
  }));
  assert.equal(g.kayitlar.length, 2);
  assert.equal(g.kayitlar[0].l, undefined);
  assert.equal(g.kayitlar[1].f, undefined);          // negatif tutar atılır
  assert.equal(g.kayitlar[1].g, undefined);          // bilinmeyen etiket atılır
  assert.equal(g.atlanan, 2);
  assert.equal(g.ayarlar.brands[0].name.length, 40);
  assert.equal(g.ayarlar.brands[0].type, "orta");
  assert.equal(g.ayarlar.brands[0].limit, 60);
  assert.equal(g.ayarlar.brands[0].fiyat, null);
  assert.equal(g.ayarlar.brands[0].adet, 1);
  assert.equal(g.ayarlar.warnAt, 5);
  assert.equal(g.ayarlar.dayStart, 0);
  assert.deepEqual(g.ayarlar.aralik, { acik: false, dk: 60 });     // eski yedekte yok: kapalı
});

test("birleştirme: cihazdaki kayıtlar kalır, yeni olanlar eklenir, tekrar etmez", () => {
  const mevcut = {
    ayarlar: ayarlariDuzenle({ brands: [{ id: "m1", name: "Benim", type: "agir", limit: 7 }], active: "m1" }),
    kayitlar: [{ id: "a1", t: 1, gun: "2026-11-30", l: 7 }],
    istekler: []
  };
  const gelen = yedekCoz(oku("sema-0-localstorage.json"));
  const s = birlestir(mevcut, gelen, true);
  assert.deepEqual(s.yeniKayit.map((e) => e.id), ["a2", "b1"]);   // a1 zaten var
  assert.equal(s.kayitlar.length, 3);
  assert.equal(s.ayarlar.active, "m1");                          // cihaz ayarları korunur
  assert.deepEqual(s.ayarlar.brands.map((b) => b.id), ["m1", "btest1"]); // örnek markalar eklenmez
  assert.equal(s.eklenenMarka, 1);
  // ikinci kez birleştirmek hiçbir şey eklemez
  const s2 = birlestir({ ayarlar: s.ayarlar, kayitlar: s.kayitlar, istekler: s.istekler }, gelen, true);
  assert.equal(s2.yeniKayit.length, 0);
  assert.equal(s2.eklenenMarka, 0);
});

test("birleştirme: cihazda ayar kaydedilmemişse yedekteki ayarlar alınır", () => {
  const mevcut = { ayarlar: ayarlariDuzenle(null), kayitlar: [], istekler: [] };
  const s = birlestir(mevcut, yedekCoz(oku("sema-1.json")), false);
  assert.equal(s.ayarlar.active, "btest3");
  assert.equal(s.ayarlar.tema, "koyu");
});
