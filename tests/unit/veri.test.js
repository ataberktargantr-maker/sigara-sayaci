// Bilgi dosyalarının (data/*.json) denetimi: her bilgi kaynaklı, her sayı kaynaktaki cümlede geçiyor.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const oku = (ad) => JSON.parse(readFileSync(new URL("../../data/" + ad, import.meta.url), "utf8"));
const TARIH = /^\d{4}-\d{2}-\d{2}$/;

function kaynaklariDenetle(kaynaklar, ad) {
  for (const [id, k] of Object.entries(kaynaklar)) {
    assert.match(k.url, /^https:\/\//, ad + " " + id + ": url");
    assert.match(k.erisim, TARIH, ad + " " + id + ": erişim tarihi");
    assert.ok(k.yayin === null || TARIH.test(k.yayin), ad + " " + id + ": yayın tarihi");
    assert.ok(k.ad && k.kisa, ad + " " + id + ": ad/kısa ad");
  }
}

/** Metindeki her sayı, maddenin kaynak alıntılarından birinde geçmeli. */
function sayilarKaynakta(metin, alintilar, ne) {
  for (const sayi of metin.match(/\d+/g) || []) {
    assert.ok(alintilar.some((a) => new RegExp("(^|\\D)" + sayi + "(\\D|$)").test(a)), ne + ": '" + sayi + "' hiçbir kaynak alıntısında yok");
  }
}

test("saglik.json: güncelleme tarihi, kaynaklar, sıralı süreler", () => {
  const d = oku("saglik.json");
  assert.match(d.guncelleme, TARIH);
  kaynaklariDenetle(d.kaynaklar, "saglik");
  let onceki = 0;
  for (const z of d.zaman) {
    assert.ok(z.dk > onceki, z.sure + ": süreler artan sırada olmalı");
    onceki = z.dk;
  }
});

test("saglik.json: her madde kaynaklı ya da 'Doğrulanamadı'; sayılar kaynakta geçiyor", () => {
  const d = oku("saglik.json");
  for (const z of d.zaman) {
    if (z.dogrulanamadi) {
      assert.equal(z.kaynak.length, 0, z.sure);
      assert.match(z.metin, /^Doğrulanamadı/, z.sure);
      continue;
    }
    assert.ok(z.kaynak.length > 0, z.sure + ": kaynak yok");
    for (const x of z.kaynak) {
      assert.ok(d.kaynaklar[x.id], z.sure + ": bilinmeyen kaynak " + x.id);
      assert.ok(x.alinti && x.alinti.length > 10, z.sure + ": alıntı yok");
    }
    sayilarKaynakta(z.sure + " " + z.metin, z.kaynak.map((x) => x.alinti), z.sure);
  }
});

test("destek.json: her madde kaynaklı; sayılar kaynakta ya da hesabı yazılı", () => {
  const d = oku("destek.json");
  assert.match(d.guncelleme, TARIH);
  kaynaklariDenetle(d.kaynaklar, "destek");
  const maddeler = [].concat(...d.hatlar.map((h) => h.maddeler), d.yoksunluk.genel, d.yoksunluk.belirtiler);
  assert.ok(maddeler.length >= 10);
  for (const m of maddeler) {
    assert.ok(m.kaynak.length > 0, m.metin + ": kaynak yok");
    for (const x of m.kaynak) {
      assert.ok(d.kaynaklar[x.id], "bilinmeyen kaynak " + x.id);
      assert.ok(x.alinti && x.alinti.length > 10);
    }
    const turetilen = Object.keys(m.turetilen || {});
    const metin = (m.ad || "") + " " + m.metin;
    for (const sayi of metin.match(/\d+/g) || []) {
      const kaynakta = m.kaynak.some((x) => new RegExp("(^|\\D)" + sayi + "(\\D|$)").test(x.alinti));
      assert.ok(kaynakta || turetilen.includes(sayi), metin + ": '" + sayi + "' kaynakta yok, hesabı da yazılmamış");
    }
  }
  for (const h of d.hatlar) {
    assert.match(h.tel, /^\d{3}$/);
    assert.ok(h.maddeler.some((m) => m.kaynak.some((x) => x.alinti.includes(h.tel))), h.ad + ": numara kaynakta geçmiyor");
  }
});
