// İkonları SVG'den üretir: node tools/ikonlar.cjs && python3 tools/png_kucult.py icons/*.png
// Logo: "çetele" — dört sigara ve üstünden geçen çizgi, turuncu zeminde.
// Maskable sürümlerde çizim, güvenli alanın (merkezdeki %80'lik daire) içinde kalır.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const KREM = "#FBF7EE", MANTAR = "#E0A055", KOYU = "#2A1A12", CIZGI = "#151612";
const ZEMIN = {
  turuncu: ["#FF8A4C", "#E9481C"],
  yesil: ["#5CC48C", "#23744A"]
};

// Dik duran tek sigara: üstte kor, altta filtre.
function sigara(x, y, w, h, kor) {
  const r = w / 2, f = h * 0.30, k = h * 0.09;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${KREM}"/>` +
    `<path d="M${x} ${y + h - f} h${w} v${f - r} a${r} ${r} 0 0 1 ${-w} 0 z" fill="${MANTAR}"/>` +
    `<path d="M${x} ${y + r} a${r} ${r} 0 0 1 ${w} 0 v${k} h${-w} z" fill="${kor}"/>`;
}

function zemin(S, renk, koseler, id) {
  const [a, b] = ZEMIN[renk];
  return `<defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">` +
    `<stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>` +
    `<rect width="${S}" height="${S}" rx="${koseler ? S * 0.22 : 0}" fill="url(#${id})"/>`;
}

// Ana logo. olcek < 1 çizimi küçültür (maskable güvenli alan için).
function logo(S, koseler, olcek = 1) {
  const w = S * 0.10, h = S * 0.47, ara = S * 0.042, n = 4;
  const top = n * w + (n - 1) * ara, x0 = (S - top) / 2, y0 = (S - h) / 2;
  let g = "";
  for (let i = 0; i < n; i++) g += sigara(x0 + i * (w + ara), y0 + (i % 2 ? S * 0.012 : 0), w, h, KOYU);
  const x1 = x0 - S * 0.05, y1 = y0 + h * 0.78, x2 = x0 + top + S * 0.05, y2 = y0 + h * 0.22;
  const c = S / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">` +
    zemin(S, "turuncu", koseler, "z") +
    `<g transform="translate(${c} ${c}) scale(${olcek}) rotate(-8) translate(${-c} ${-c})">${g}` +
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#F4652A" stroke-width="${S * 0.12}" stroke-linecap="round"/>` +
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${CIZGI}" stroke-width="${S * 0.072}" stroke-linecap="round"/></g></svg>`;
}

// Kısayol ikonları: tek sigara ve yanında işaret (+ ya da ✓).
function kisayol(S, tur, koseler, olcek = 1) {
  const renk = tur === "ekle" ? "turuncu" : "yesil";
  const w = S * 0.14, h = S * 0.56, x = S * 0.24, y = (S - h) / 2;
  const kor = tur === "ekle" ? KOYU : "#9AA39C";
  const kal = S * 0.085, mx = S * 0.66, my = S * 0.5, d = S * 0.13;
  const isaret = tur === "ekle"
    ? `<path d="M${mx - d} ${my} H${mx + d} M${mx} ${my - d} V${my + d}" stroke="${CIZGI}" stroke-width="${kal}" stroke-linecap="round" fill="none"/>`
    : `<path d="M${mx - d} ${my + d * 0.05} L${mx - d * 0.25} ${my + d * 0.8} L${mx + d * 1.05} ${my - d * 0.75}" stroke="${CIZGI}" stroke-width="${kal}" stroke-linecap="round" stroke-linejoin="round" fill="none"/>`;
  const c = S / 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${S}" height="${S}" viewBox="0 0 ${S} ${S}">` +
    zemin(S, renk, koseler, "z") +
    `<g transform="translate(${c} ${c}) scale(${olcek}) translate(${-c} ${-c})">` +
    `<g transform="rotate(-8 ${x + w / 2} ${S / 2})">${sigara(x, y, w, h, kor)}</g>` + isaret + `</g></svg>`;
}

(async () => {
  const out = path.join(__dirname, "..", "icons");
  const tarayici = await chromium.launch();
  const sayfa = await tarayici.newPage({ deviceScaleFactor: 1 });
  // [dosya, boyut, svg, saydam köşe]
  const isler = [
    ["icon-192.png", 192, logo(192, true), true],
    ["icon-512.png", 512, logo(512, true), true],
    ["maskable-192.png", 192, logo(192, false, 0.86), false],
    ["maskable-512.png", 512, logo(512, false, 0.86), false],
    ["apple-touch-icon.png", 180, logo(180, false, 0.94), false],
    ["kisayol-ekle-96.png", 96, kisayol(96, "ekle", true), true],
    ["kisayol-ekle-192.png", 192, kisayol(192, "ekle", false, 0.86), false],
    ["kisayol-istek-96.png", 96, kisayol(96, "istek", true), true],
    ["kisayol-istek-192.png", 192, kisayol(192, "istek", false, 0.86), false]
  ];
  for (const [ad, S, svg, saydam] of isler) {
    await sayfa.setViewportSize({ width: S, height: S });
    await sayfa.setContent(`<html><body style="margin:0;background:${saydam ? "transparent" : "#E9481C"}">${svg}</body></html>`);
    await sayfa.screenshot({ path: path.join(out, ad), omitBackground: saydam, clip: { x: 0, y: 0, width: S, height: S } });
  }
  fs.writeFileSync(path.join(out, "favicon.svg"), logo(64, true) + "\n");
  await tarayici.close();
  console.log("ikonlar üretildi");
})();
