// Arama yardımcıları: Türkçe harf ve büyük/küçük harf farkı, "Listeden seç" listesi.
import { test } from "node:test";
import assert from "node:assert/strict";
import { aramaMetni, kelimeler, uyar, cesitListesi } from "../../js/core/arama.js";

test("arama Türkçe harf ve büyük/küçük harf farkı gözetmez", () => {
  assert.equal(aramaMetni("İÇİM"), "icim");
  assert.equal(aramaMetni("ıçım"), "icim");
  assert.equal(aramaMetni("Şişli Gümüş"), "sisli gumus");
  assert.deepEqual(kelimeler("  MARLBORO   touch "), ["marlboro", "touch"]);
  assert.ok(uyar("marlboro touch blue", kelimeler("touch MARL")));
  assert.ok(!uyar("marlboro touch blue", kelimeler("red")));
});

test("çeşit listesi resmî sırayla marka + çeşit adını verir", () => {
  const d = { sirketler: [{ sayfa: "Şirket A", markalar: [{ ad: "Marka", cesitler: [{ ibare: "Mavi", diger: "KS" }, { ibare: "Kırmızı", diger: "" }] }] }] };
  const l = cesitListesi(d);
  assert.deepEqual(l.map((x) => x.ad), ["Marka Mavi", "Marka Kırmızı"]);
  assert.equal(l[0].sirket, "Şirket A");
  assert.ok(l[1].ara.includes("kirmizi") && l[1].ara.includes("sirket a"));
});
