// Arama yardımcıları: Rehber'deki arama ve marka formundaki "Listeden seç". Saf modül.

/** Aramada büyük/küçük harf ve Türkçe harf farkı gözetilmez: "İçim", "icim", "ICIM" aynıdır. */
export function aramaMetni(s) {
  return String(s).toLocaleLowerCase("tr").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/ı/g, "i");
}

/** Arama kutusundaki metnin kelimeleri. */
export const kelimeler = (q) => aramaMetni(q).split(/\s+/).filter(Boolean);

/** Metin, her kelimeyi içeriyor mu? */
export const uyar = (metin, k) => k.every((x) => metin.includes(x));

/** Marka formundaki "Listeden seç" için düz liste: marka + çeşit, şirket. Sıra resmî listedeki gibidir. */
export function cesitListesi(d) {
  const out = [];
  for (const s of d.sirketler) {
    for (const m of s.markalar) {
      for (const c of m.cesitler) {
        const ad = m.ad + " " + c.ibare;
        out.push({ ad, sirket: s.sayfa, ara: aramaMetni(ad + " " + s.sayfa + " " + c.diger) });
      }
    }
  }
  return out;
}
