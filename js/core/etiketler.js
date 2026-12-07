// "Neden içtin?" etiketleri. Anahtarlar kayıtlarda (g alanı) ve yedeklerde saklanır: değiştirilmez, yalnızca eklenir.

export const ETIKETLER = [
  { k: "kahve", ad: "Kahve" },
  { k: "yemek", ad: "Yemek sonrası" },
  { k: "stres", ad: "Stres" },
  { k: "sikinti", ad: "Can sıkıntısı" },
  { k: "alkol", ad: "Alkol" },
  { k: "sosyal", ad: "Sosyal ortam" },
  { k: "uyanis", ad: "Uyanınca" },
  { k: "araba", ad: "Araba" }
];

export const ETIKET_AD = Object.fromEntries(ETIKETLER.map((e) => [e.k, e.ad]));
