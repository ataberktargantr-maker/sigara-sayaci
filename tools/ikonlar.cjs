// İkonları SVG'den üretir: node tools/ikonlar.cjs
// Sigara, maskable güvenli alanın (merkezdeki %80'lik daire) içinde kalır.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

function sanat(S, arka, koseler) {
  const L = 0.66 * S, h = 0.15 * S, x = (S - L) / 2, y = S * 0.53 - h / 2;
  const f = L * 0.26, kul = L * 0.07, kor = L * 0.05, r = h * 0.18;
  const pap = x + f, pend = x + L - kul;
  const rad = koseler ? S * 0.22 : 0;
  const dum = `M ${x + L - kul * 0.5} ${y - S * 0.035} c ${S * 0.035} ${-S * 0.04} ${-S * 0.045} ${-S * 0.07} ${-S * 0.015} ${-S * 0.12} s ${-S * 0.04} ${-S * 0.06} ${-S * 0.035} ${-S * 0.085}`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">
  <rect width="${S}" height="${S}" rx="${rad}" fill="${arka}"/>
  <path d="${dum}" fill="none" stroke="#8C8E89" stroke-width="${S * 0.022}" stroke-linecap="round" opacity=".85"/>
  <rect x="${x}" y="${y}" width="${f + r}" height="${h}" rx="${r}" fill="#C4843F"/>
  <rect x="${pap}" y="${y}" width="${pend - pap}" height="${h}" fill="#FFFFFF"/>
  <rect x="${pap}" y="${y}" width="${S * 0.012}" height="${h}" fill="#D9B35A"/>
  <rect x="${pend - kor}" y="${y}" width="${kor}" height="${h}" fill="#C9400F"/>
  <rect x="${pend}" y="${y}" width="${kul}" height="${h}" rx="${r * 0.6}" fill="#8C8E89"/>
</svg>`;
}

(async () => {
  const out = path.join(__dirname, "..", "icons");
  const tarayici = await chromium.launch();
  const sayfa = await tarayici.newPage({ deviceScaleFactor: 1 });
  const isler = [
    ["icon-192.png", 192, true, "transparent"],
    ["icon-512.png", 512, true, "transparent"],
    ["maskable-192.png", 192, false],
    ["maskable-512.png", 512, false],
    ["apple-touch-icon.png", 180, false]
  ];
  for (const [ad, S, koseler, zemin] of isler) {
    await sayfa.setViewportSize({ width: S, height: S });
    await sayfa.setContent(`<html><body style="margin:0;background:${zemin || "#1A1B19"}">${sanat(S, "#1A1B19", koseler)}</body></html>`);
    await sayfa.screenshot({ path: path.join(out, ad), omitBackground: zemin === "transparent", clip: { x: 0, y: 0, width: S, height: S } });
  }
  fs.writeFileSync(path.join(out, "favicon.svg"), sanat(64, "#1A1B19", true) + "\n");
  await tarayici.close();
  console.log("ikonlar üretildi");
})();
