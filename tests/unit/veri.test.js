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

// ---------- Rehber: sigaralar, zararlı maddeler, çakmaklar ----------

/** JSON içindeki her bilgi maddesi ({metin, kaynak}) ve yolu. */
function maddeler(nesne, yol = "", out = []) {
  if (Array.isArray(nesne)) nesne.forEach((x, i) => maddeler(x, yol + "[" + i + "]", out));
  else if (nesne && typeof nesne === "object") {
    if (typeof nesne.metin === "string" && Array.isArray(nesne.kaynak)) out.push([yol, nesne]);
    for (const [k, v] of Object.entries(nesne)) if (k !== "kaynaklar") maddeler(v, yol + "." + k, out);
  }
  return out;
}

/** Her madde kaynaklı ya da açıkça "Doğrulanamadı"; her sayı alıntıda geçiyor ya da hesabı yazılı. */
function rehberDenetle(ad) {
  const d = oku(ad);
  assert.equal(d.surum, 1, ad + ": sürüm");
  assert.match(d.guncelleme, TARIH, ad + ": güncelleme");
  kaynaklariDenetle(d.kaynaklar, ad);
  const liste = maddeler(d);
  assert.ok(liste.length > 20, ad + ": madde sayısı");
  for (const [yol, m] of liste) {
    const ne = ad + yol;
    if (!m.kaynak.length) {
      assert.equal(m.dogrulanamadi, true, ne + ": kaynak yok ama 'Doğrulanamadı' değil");
      assert.match(m.metin, /^Doğrulanamadı/, ne);
      assert.doesNotMatch(m.metin.replace(/ISO \d+|EN \d+/g, ""), /\d/, ne + ": doğrulanamayan maddede sayı");
      continue;
    }
    assert.ok(!m.dogrulanamadi, ne);
    for (const x of m.kaynak) {
      assert.ok(d.kaynaklar[x.id], ne + ": bilinmeyen kaynak " + x.id);
      assert.ok(x.alinti && x.alinti.length >= 8, ne + ": alıntı yok");
    }
    const turetilen = Object.keys(m.turetilen || {});
    for (const sayi of m.metin.match(/\d+/g) || []) {
      const kaynakta = m.kaynak.some((x) => new RegExp("(^|\\D)" + sayi + "(\\D|$)").test(x.alinti));
      assert.ok(kaynakta || turetilen.includes(sayi), ne + ": '" + sayi + "' kaynakta yok, hesabı da yazılmamış");
    }
  }
  return d;
}

/** Başlık ve açıklamalarda kaynaksız sayı olmasın (sayılar yalnızca kaynaklı maddelerde). */
function basliklardaSayiYok(nesne, ad, yol = "") {
  if (Array.isArray(nesne)) nesne.forEach((x, i) => basliklardaSayiYok(x, ad, yol + "[" + i + "]"));
  else if (nesne && typeof nesne === "object") {
    for (const [k, v] of Object.entries(nesne)) {
      if (k === "kaynaklar" || k === "kaynak") continue;
      if ((k === "baslik" || k === "aciklama") && typeof v === "string") assert.doesNotMatch(v, /\d/, ad + yol + "." + k + ": kaynaksız sayı");
      else basliklardaSayiYok(v, ad, yol + "." + k);
    }
  }
}

test("sigaralar.json: kaynaklı; katran/nikotin/CO, fiyat ve renk 'Doğrulanamadı'", () => {
  const d = rehberDenetle("sigaralar.json");
  basliklardaSayiYok(d, "sigaralar");
  for (const alan of ["katran", "nikotin", "co", "fiyat", "renk", "filtre", "kapsul", "harman", "uzunluk"]) {
    assert.ok(d.ortak.dogrulanamadi.includes(alan), alan + " doğrulanamadı listesinde olmalı");
  }
  assert.equal(d.ortak.adet.metin, "20");
  let cesit = 0;
  for (const s of d.sirketler) {
    assert.ok(s.ad && s.sayfa && s.markalar.length, s.sayfa);
    for (const m of s.markalar) {
      assert.ok(m.cesitler.length, m.ad);
      for (const c of m.cesitler) {
        cesit++;
        assert.deepEqual(Object.keys(c).sort(), ["diger", "ibare"], m.ad + ": çeşitte yalnızca listede yazanlar olmalı");
      }
      for (const a of ["mense", "sahip"]) assert.ok(m[a] === null || m[a].kaynak.length, m.ad + " " + a);
    }
  }
  assert.ok(d.listeKaynak.metin.includes(d.sirketler.length + " şirket, " + cesit + " çeşit"), "şirket/çeşit sayısı listeyle tutmuyor");
  // Yasal üst sınırlar Resmî Gazete'den
  const sinir = d.giris[0].maddeler[0];
  assert.match(sinir.metin, /10 mg katran.*1 mg nikotin.*10 mg karbon monoksit/);
  assert.ok(sinir.kaynak.every((x) => x.id === "rg-2019"));
});

test("zararli.json: istenen maddelerin hepsi var; IARC grubu listeden", () => {
  const d = rehberDenetle("zararli.json");
  basliklardaSayiYok(d, "zararli");
  const adlar = d.maddeler.map((m) => m.ad);
  for (const ad of ["Formaldehit", "Benzen", "Asetaldehit", "Akrolein", "NNK", "NNN", "Polonyum-210", "Arsenik", "Kadmiyum", "Kurşun",
    "Amonyak", "Hidrojen siyanür", "1,3-Bütadien", "Nikotin", "Katran (zifir)", "Karbon monoksit (CO)"]) {
    assert.ok(adlar.includes(ad), ad + " eksik");
  }
  for (const m of d.maddeler) {
    assert.ok(m.iarc && m.iarc.kaynak.length, m.ad + ": IARC bilgisi kaynaklı olmalı");
    if (m.iarc.grup) {
      assert.ok(d.iarcGruplar[m.iarc.grup], m.ad + ": bilinmeyen grup");
      assert.ok(m.iarc.kaynak.some((x) => x.id === "iarc-liste" && x.alinti.includes("Group " + m.iarc.grup)), m.ad + ": grup, IARC listesindeki satırda yok");
    }
    assert.ok(m.etki.length, m.ad + ": vücuttaki etkisi");
  }
  const basliklar = d.konular.map((k) => k.baslik).join(" | ");
  assert.match(basliklar, /Nikotin/);
  assert.match(basliklar, /Pasif/);
  assert.match(basliklar, /e-sigara/);
});

test("cakmaklar.json: türler, markalar, güvenlik; fiyat yok", () => {
  const d = rehberDenetle("cakmaklar.json");
  basliklardaSayiYok(d, "cakmaklar");
  assert.equal(d.turler.length, 5);
  for (const t of d.turler) for (const a of d.turAlanlari) assert.ok(a.id in t, t.ad + ": " + a.id + " alanı yok");
  const markalar = d.markalar.map((m) => m.ad);
  for (const ad of ["BIC", "Clipper", "Zippo", "Tokai", "Cricket", "Colibri", "S.T. Dupont", "Dunhill", "Ronson", "IM Corona", "Djeep", "Feudor"]) {
    assert.ok(markalar.includes(ad), ad + " eksik");
  }
  for (const m of d.markalar) {
    for (const a of d.markaAlanlari) assert.ok(a.id in m, m.ad + ": " + a.id + " alanı yok");
    assert.equal(m.fiyat, null, m.ad + ": fiyat doğrulanamadı, yazılmamalı");
  }
  const basliklar = d.guvenlik.map((g) => g.baslik).join(" | ");
  assert.match(basliklar, /Uçakta/);
  // Türkiye pazarı: tarihli kaynaklardan (gazete yazısı ve dış ticaret verisi); marka sıralaması (pazar payı) yok
  const pazar = d.pazar.flatMap((g) => g.maddeler);
  assert.ok(pazar.length >= 5);
  assert.ok(d.pazar[0].maddeler.filter((m) => m.kaynak.length).every((m) => m.kaynak.every((x) => x.id === "hurriyet-2007")));
  assert.ok(pazar.filter((m) => m.kaynak.length).every((m) => m.kaynak.every((x) => x.id === "hurriyet-2007" || x.id.startsWith("oec-"))));
  assert.equal(d.kaynaklar["hurriyet-2007"].yayin, "2007-06-03");
  for (const m of pazar) assert.doesNotMatch(m.metin, /en büyük|lider|pazar payı|payla/i, "marka sıralaması: " + m.metin);
  assert.ok(pazar.some((m) => m.dogrulanamadi), "güncel pazar verisi için 'Doğrulanamadı' maddesi olmalı");
  assert.ok(JSON.stringify(d.guvenlik).includes("ISO 9994") && JSON.stringify(d.guvenlik).includes("EN 13869"));
});

test("rehber: satın alma bağlantısı ya da görsel yok", () => {
  for (const ad of ["sigaralar.json", "zararli.json", "cakmaklar.json"]) {
    const metin = readFileSync(new URL("../../data/" + ad, import.meta.url), "utf8");
    assert.doesNotMatch(metin, /\.(png|jpe?g|webp|gif|svg)"/i, ad + ": görsel");
    assert.doesNotMatch(metin, /satın alın|sepete|indirim|kampanya/i, ad + ": satın alma");
  }
});
