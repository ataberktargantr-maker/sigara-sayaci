// Dışa aktarma: yedek dosya adı ve Excel'de açılan CSV. Saf modül.
// CSV, Türkçe Excel'in beklediği biçimde: UTF-8 BOM, ";" ayırıcı, ondalık virgül, CRLF satır sonu.

import { tarihAnahtari, pad } from "./limit.js";
import { ETIKET_AD } from "./etiketler.js";

export function yedekDosyaAdi(simdi = new Date()) { return "sigara-sayaci-yedek-" + tarihAnahtari(simdi) + ".json"; }
export function csvDosyaAdi(simdi = new Date()) { return "sigara-sayaci-kayitlar-" + tarihAnahtari(simdi) + ".csv"; }

const BASLIKLAR = ["Tür", "Tarih", "Saat", "Sayılan gün", "Marka", "Günlük limit", "Sigara başı (TL)", "Neden"];

/** Bir hücreyi CSV'ye uygun yazar. Metin hücreleri formül sanılmasın diye (=, +, -, @ ile başlıyorsa) önüne ' eklenir. */
export function hucre(v, metinMi) {
  let s = v == null ? "" : String(v);
  if (metinMi && /^[=+\-@\t\r]/.test(s)) s = "'" + s;
  if (/[;"\r\n]/.test(s)) s = '"' + s.replace(/"/g, '""') + '"';
  return s;
}

const tarihTR = (d) => pad(d.getDate()) + "." + pad(d.getMonth() + 1) + "." + d.getFullYear();
const gunTR = (g) => { const p = g.split("-"); return p[2] + "." + p[1] + "." + p[0]; };
const ondalik = (n) => (n == null ? "" : String(Math.round(n * 10000) / 10000).replace(".", ","));

/** Kayıtları ve "içmedim" kayıtlarını zaman sırasıyla tek tabloya yazar. */
export function csvOlustur({ ayarlar, kayitlar, istekler }) {
  const markaAdi = new Map((ayarlar && ayarlar.brands ? ayarlar.brands : []).map((b) => [b.id, b.name]));
  const satirlar = [];
  for (const e of kayitlar) satirlar.push({ t: e.t, s: e });
  for (const e of istekler || []) satirlar.push({ t: e.t, i: e });
  satirlar.sort((a, b) => a.t - b.t);
  const out = [BASLIKLAR.map((b) => hucre(b, true)).join(";")];
  for (const r of satirlar) {
    const d = new Date(r.t);
    const saat = pad(d.getHours()) + ":" + pad(d.getMinutes());
    if (r.s) {
      const e = r.s;
      out.push([hucre("Sigara", true), tarihTR(d), saat, gunTR(e.gun), hucre(e.n || markaAdi.get(e.b) || "", true),
        e.l == null ? "" : e.l, ondalik(e.f), hucre(e.g ? ETIKET_AD[e.g] || "" : "", true)].join(";"));
    } else {
      out.push([hucre("İstek (içilmedi)", true), tarihTR(d), saat, gunTR(r.i.gun), "", "", "", ""].join(";"));
    }
  }
  return "﻿" + out.join("\r\n") + "\r\n";
}
