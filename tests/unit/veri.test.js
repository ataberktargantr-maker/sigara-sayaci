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
