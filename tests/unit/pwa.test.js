// PWA dosyalarının denetimi: service worker ön bellek listesi eksiksiz mi, manifest ve ikonlar doğru mu.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, existsSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";

const KOK = fileURLToPath(new URL("../../", import.meta.url));
const oku = (p) => readFileSync(join(KOK, p), "utf8");

function swListesi() {
  const sw = oku("sw.js");
  const m = sw.match(/const DOSYALAR = \[([\s\S]*?)\];/);
  return Array.from(m[1].matchAll(/"([^"]+)"/g), (x) => x[1]);
}

function dosyalar(dizin) {
  const out = [];
  const gez = (d) => {
    for (const ad of readdirSync(join(KOK, d))) {
      const p = join(d, ad);
      if (statSync(join(KOK, p)).isDirectory()) gez(p); else out.push(p.split("\\").join("/"));
    }
  };
  if (existsSync(join(KOK, dizin))) gez(dizin);
  return out;
}

test("service worker listesindeki her dosya var", () => {
  for (const f of swListesi()) assert.ok(existsSync(join(KOK, f)), "eksik dosya: " + f);
});

test("uygulamanın her dosyası service worker listesinde (internetsiz çalışma)", () => {
  const liste = new Set(swListesi());
  const gerekli = ["index.html", "manifest.webmanifest"]
    .concat(dosyalar("js"), dosyalar("css"), dosyalar("data"), dosyalar("icons"))
    .concat(dosyalar("fonts").filter((f) => f.endsWith(".woff2")));
  for (const f of gerekli) assert.ok(liste.has(f), "service worker listesinde yok: " + f);
});

test("index.html'in yüklediği her yerel dosya listede, dış adrese istek yok", () => {
  const html = oku("index.html");
  const liste = new Set(swListesi());
  for (const m of html.matchAll(/(?:href|src)="([^"#]+)"/g)) {
    const u = m[1];
    assert.ok(!/^(https?:)?\/\//.test(u), "dış adres: " + u);
    assert.ok(liste.has(u), "listede yok: " + u);
  }
  assert.ok(!/fonts\.googleapis|window\.claude/.test(html + oku("js/app.js") + oku("css/app.css")));
});

test("JS modüllerinin içe aktardığı her dosya listede", () => {
  const liste = new Set(swListesi());
  for (const f of dosyalar("js")) {
    const kod = oku(f);
    for (const m of kod.matchAll(/from "(\.[^"]+)"/g)) {
      const hedef = relative(KOK, join(KOK, f, "..", m[1])).split("\\").join("/");
      assert.ok(liste.has(hedef), f + " → " + hedef + " listede yok");
    }
  }
});

function pngBoyut(p) {
  const b = readFileSync(join(KOK, p));
  assert.equal(b.toString("ascii", 1, 4), "PNG", p + " PNG değil");
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

test("manifest kurulabilirlik alanlarını içeriyor, ikon boyutları doğru", () => {
  const m = JSON.parse(oku("manifest.webmanifest"));
  for (const k of ["name", "short_name", "start_url", "scope", "display", "background_color", "theme_color", "icons", "id"]) {
    assert.ok(m[k], "manifest alanı eksik: " + k);
  }
  assert.equal(m.lang, "tr");
  assert.equal(m.display, "standalone");
  for (const boyut of ["192x192", "512x512"]) {
    for (const amac of ["any", "maskable"]) {
      const ik = m.icons.find((i) => i.sizes === boyut && i.purpose === amac);
      assert.ok(ik, boyut + " " + amac + " ikonu yok");
      const [w, h] = pngBoyut(ik.src);
      assert.equal(w + "x" + h, boyut, ik.src);
    }
  }
  assert.deepEqual(pngBoyut("icons/apple-touch-icon.png"), [180, 180]);
});

test("açılış ekranı koyu, ana ekran kısayolları doğru", () => {
  const m = JSON.parse(oku("manifest.webmanifest"));
  assert.equal(m.background_color, "#121311");
  assert.equal(m.theme_color, "#121311");
  const liste = new Set(swListesi());
  const yollar = m.shortcuts.map((k) => k.url);
  assert.deepEqual(yollar, ["./#/ekle", "./#/istek"]);
  for (const k of m.shortcuts) {
    assert.ok(k.name && k.short_name && k.description, "kısayol adları eksik: " + k.url);
    assert.ok(k.short_name.length <= 12, "kısa ad uzun: " + k.short_name);
    assert.ok(k.icons.some((i) => i.sizes === "96x96"), k.name + ": 96x96 ikon yok");
    for (const i of k.icons) {
      const [w, h] = pngBoyut(i.src);
      assert.equal(w + "x" + h, i.sizes, i.src);
      assert.ok(liste.has(i.src), "service worker listesinde yok: " + i.src);
    }
  }
  // Yollar uygulamada tanınıyor
  const app = oku("js/app.js");
  assert.match(app, /KISAYOLLAR = \["ekle", "istek"\]/);
});
