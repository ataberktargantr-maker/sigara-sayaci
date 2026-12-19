// Dışa aktarma: CSV biçimi (Türkçe Excel) ve dosya adları.
import { test } from "node:test";
import assert from "node:assert/strict";
import { csvOlustur, hucre, yedekDosyaAdi, csvDosyaAdi } from "../../js/core/disa.js";

const t = (s) => new Date(s).getTime();

test("dosya adları tarihli", () => {
  const d = new Date(2026, 11, 7, 9, 30);
  assert.equal(yedekDosyaAdi(d), "sigara-sayaci-yedek-2026-12-07.json");
  assert.equal(csvDosyaAdi(d), "sigara-sayaci-kayitlar-2026-12-07.csv");
});

test("CSV: BOM, ; ayırıcı, CRLF, ondalık virgül, zaman sırası, içmedim satırları", () => {
  const csv = csvOlustur({
    ayarlar: { brands: [{ id: "a", name: "Deneme" }] },
    kayitlar: [
      { id: "2", t: t("2026-12-06T02:15:00"), gun: "2026-12-05", b: "a", n: "Deneme", l: 8, f: 5.275, g: "kahve" },
      { id: "1", t: t("2026-12-05T09:00:00"), gun: "2026-12-05", b: "a", l: 12 }
    ],
    istekler: [{ id: "i", t: t("2026-12-05T20:00:00"), gun: "2026-12-05" }, { id: "j", t: t("2026-12-05T21:00:00"), gun: "2026-12-05", g: "stres" }]
  });
  assert.ok(csv.startsWith("﻿"));
  assert.ok(csv.endsWith("\r\n"));
  const satirlar = csv.slice(1).trimEnd().split("\r\n");
  assert.equal(satirlar[0], "Tür;Tarih;Saat;Sayılan gün;Marka;Günlük limit;Sigara başı (TL);Neden");
  assert.equal(satirlar[1], "Sigara;05.12.2026;09:00;05.12.2026;Deneme;12;;");      // ad kayıtta yoksa markadan
  assert.equal(satirlar[2], "İstek (içilmedi);05.12.2026;20:00;05.12.2026;;;;");
  assert.equal(satirlar[3], "İstek (içilmedi);05.12.2026;21:00;05.12.2026;;;;Stres");  // "içmedim" nedeni
  assert.equal(satirlar[4], "Sigara;06.12.2026;02:15;05.12.2026;Deneme;8;5,275;Kahve"); // gece yarısından sonra, önceki güne sayılmış
  assert.equal(satirlar.length, 5);
});

test("CSV: tırnak, ayırıcı ve formül sanılabilecek metinler güvenli yazılır", () => {
  assert.equal(hucre('Marka "X"; uzun', true), '"Marka ""X""; uzun"');
  assert.equal(hucre("=HYPERLINK(1)", true), "'=HYPERLINK(1)");
  assert.equal(hucre("-5", true), "'-5");
  assert.equal(hucre("satır\nsonu", true), '"satır\nsonu"');
  assert.equal(hucre(null), "");
  const csv = csvOlustur({ ayarlar: null, kayitlar: [{ id: "1", t: t("2026-12-05T09:00:00"), gun: "2026-12-05", n: "@marka;1", l: 8 }], istekler: [] });
  assert.match(csv, /;"'@marka;1";/);
});
