// Uçtan uca denetim (Chromium, 360 px telefon görünümü):
// kurulabilirlik, internetsiz açılış ve sayım, yatay kaydırma, limit uyarıları,
// yedekten geri yükleme, eski verinin taşınması, localStorage yedeği ve güncelleme akışı.
// Çalıştırma: npm run test:e2e   (ekran görüntüleri tests/e2e/ciktilar/ altına yazılır)
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import assert from "node:assert/strict";
import { baslat } from "./sunucu.mjs";
import { SEMA, yedekCoz } from "../../js/core/yedek.js";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const CIKTI = fileURLToPath(new URL("./ciktilar/", import.meta.url));
const FIXTURE = fileURLToPath(new URL("../fixtures/sema-0-localstorage.json", import.meta.url));
mkdirSync(CIKTI, { recursive: true });

const GENISLIK = 360;
const ANDROID_UA = "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
const IPHONE_UA = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";

let gecen = 0;
const hatalar = [];
async function adim(ad, fn) {
  try { await fn(); gecen++; console.log("  ✓ " + ad); }
  catch (e) { hatalar.push(ad); console.log("  ✗ " + ad + "\n    " + (e && e.message ? e.message.split("\n").slice(0, 4).join("\n    ") + "\n    " + ((e.stack || "").split("\n").find((x) => x.includes("calistir.mjs")) || "") : e)); }
}

async function yatayKaydirmaYok(sayfa, ne) {
  const r = await sayfa.evaluate(() => ({
    doc: document.documentElement.scrollWidth,
    body: document.body.scrollWidth,
    w: window.innerWidth
  }));
  assert.ok(r.doc <= r.w && r.body <= r.w, ne + ": yatay taşma " + JSON.stringify(r));
}

async function swHazir(sayfa) {
  await sayfa.evaluate(async () => {
    await navigator.serviceWorker.ready;
    if (!navigator.serviceWorker.controller) {
      await new Promise((r) => navigator.serviceWorker.addEventListener("controllerchange", r, { once: true }));
    }
  });
}

async function dokunmaAlani(sayfa, ne) {
  // Görünen her dokunulabilir öğe en az 44×44 px; etiketin içindeki giriş, etiketin boyutunu kullanır.
  const kucuk = await sayfa.evaluate(() => Array.from(document.querySelectorAll("button, a, input, select, summary, textarea"))
    .filter((el) => el.offsetParent !== null || el.closest(".modal:not([hidden])"))
    .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
    .map((el) => {
      const hedef = (el.tagName === "INPUT" && el.closest("label")) || el;
      const r = hedef.getBoundingClientRect();
      return { t: (el.innerText || el.getAttribute("aria-label") || el.id || el.tagName).slice(0, 30), w: Math.round(r.width), h: Math.round(r.height) };
    })
    .filter((r) => r.w < 44 || r.h < 44));
  assert.deepEqual(kucuk, [], ne + ": " + JSON.stringify(kucuk));
}

const sayi = (sayfa) => sayfa.locator("#cnt").innerText();

async function ekle(sayfa, n = 1) {
  for (let i = 0; i < n; i++) {
    await sayfa.click("#add");
    await sayfa.waitForTimeout(60);
  }
}

async function ana() {
  const { sunucu, durum, port } = await baslat(0, "test-1");
  const ADRES = "http://127.0.0.1:" + port + "/sigara-sayaci/";
  const tarayici = await chromium.launch();
  const ayar = { viewport: { width: GENISLIK, height: 780 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: ANDROID_UA, locale: "tr-TR", timezoneId: "Europe/Istanbul" };

  console.log("Android görünümü, IndexedDB");
  const bag = await tarayici.newContext(ayar);
  const s = await bag.newPage();
  const konsol = [];
  s.on("console", (m) => { if (m.type() === "error") konsol.push(m.text()); });
  s.on("pageerror", (e) => konsol.push(String(e)));

  await adim("ilk açılış, service worker sayfayı yönetiyor", async () => {
    await s.goto(ADRES);
    await s.waitForSelector("#add:not([disabled])");
    await swHazir(s);
    assert.equal(await s.locator("#add-title").innerText(), "Sigara içtim");
    assert.match(await s.locator("#status").innerText(), /yalnızca bu cihazda/);
  });

  await adim("manifest okunuyor ve ikonlar erişilebilir", async () => {
    const m = await s.evaluate(async () => {
      const href = document.querySelector('link[rel="manifest"]').href;
      const j = await (await fetch(href)).json();
      const ikonlar = j.icons.concat(...j.shortcuts.map((k) => k.icons));
      const ok = await Promise.all(ikonlar.map(async (i) => (await fetch(new URL(i.src, href))).ok));
      return { j, ok };
    });
    assert.equal(m.j.display, "standalone");
    assert.equal(m.j.background_color, "#121311");
    assert.equal(m.j.shortcuts.length, 2);
    assert.ok(m.ok.every(Boolean));
  });

  await adim("360 px: sayaç sayfasında yatay kaydırma yok", async () => {
    await yatayKaydirmaYok(s, "sayaç");
    await s.screenshot({ path: CIKTI + "01-sayac-bos.png" });
  });

  await adim("dokunma alanları en az 44 px (sayaç)", async () => { await dokunmaAlani(s, "sayaç"); });

  await adim("sayım ve sayfa yenilenince kayıtların kalması", async () => {
    await ekle(s, 3);
    assert.equal(await sayi(s), "3");
    await s.reload();
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await sayi(s), "3");
    assert.equal(await s.locator("#log li").count(), 3);
  });

  await adim("uçak modu: uygulama açılıyor, sayım yapılıyor, kayıt kalıcı", async () => {
    await bag.setOffline(true);
    await s.reload();
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await sayi(s), "3");
    await ekle(s, 1);
    assert.equal(await sayi(s), "4");
    await s.reload();
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await sayi(s), "4");
    const fontlar = await s.evaluate(async () => { await document.fonts.ready; return document.fonts.check("900 40px 'Sofia Sans Extra Condensed'") && document.fonts.check("16px 'Instrument Sans'"); });
    assert.ok(fontlar, "fontlar çevrimdışı yüklenmedi");
  });

  await adim("harcama: paket fiyatı girilince bugün/hafta/ay tutarı çıkıyor", async () => {
    assert.match(await s.locator("#harcama-ic").innerText(), /paket fiyatını yazarsan/);
    await s.click('[data-act="fiyat-gir"]');
    await s.waitForSelector("#bf-fiyat");
    await s.fill("#bf-fiyat", "abc");
    await s.click('#bf button[type="submit"]');
    assert.equal(await s.locator("#bf-fiyat-err").isVisible(), true);
    await s.fill("#bf-fiyat", "100");
    assert.match(await s.locator("#bf-fiyat-not").innerText(), /Sigara başı ₺5,00/);
    await s.click('#bf button[type="submit"]');
    await s.waitForSelector("#modal", { state: "hidden" });
    // önceki 4 kayıt fiyatsız eklendi → şimdiki fiyatla (5 TL) sayılır
    assert.match(await s.locator(".rakamlar").innerText(), /Bugün\s*₺20/);
    await ekle(s, 1);
    assert.match(await s.locator(".rakamlar").innerText(), /Bugün\s*₺25/);
    const f = await s.evaluate(() => new Promise((r) => {
      const q = indexedDB.open("sigara-sayaci");
      q.onsuccess = () => { const c = q.result.transaction("kayitlar").objectStore("kayitlar").getAll(); c.onsuccess = () => r(c.result.map((e) => e.f)); };
    }));
    assert.equal(f.filter((x) => x === 5).length, 1, "yeni kayıt fiyatını taşımalı");
    await s.click("#undo");
    await s.waitForTimeout(250);
  });

  await adim("'Neden içtin?' tek dokunuşla etiket", async () => {
    await ekle(s, 1);
    await s.waitForSelector("#neden:not([hidden])");
    await yatayKaydirmaYok(s, "neden satırı");
    await dokunmaAlani(s, "neden satırı");
    await s.screenshot({ path: CIKTI + "02-neden-ictin.png" });
    await s.click('[data-etiket="stres"]');
    await s.waitForSelector("#neden", { state: "hidden" });
    assert.match(await s.locator("#log li").first().innerText(), /Stres/);
    const g = await s.evaluate(() => new Promise((r) => {
      const q = indexedDB.open("sigara-sayaci");
      q.onsuccess = () => { const c = q.result.transaction("kayitlar").objectStore("kayitlar").getAll(); c.onsuccess = () => r(c.result.map((e) => e.g).filter(Boolean)); };
    }));
    assert.deepEqual(g, ["stres"]);
    await s.click("#undo");
    await s.waitForTimeout(250);
  });

  await adim("'İstek geldi, içmedim' sayılıyor, geri alınabiliyor, sayacı değiştirmiyor", async () => {
    const once = await sayi(s);
    await s.click("#istek");
    await s.click("#istek");
    assert.equal(await s.locator("#istek-say").innerText(), "Bugün 2 kez");
    assert.match(await s.locator("#toast-msg").innerText(), /bugün 2\. kez direndin/);
    await s.click("#toast-act");
    assert.equal(await s.locator("#istek-say").innerText(), "Bugün 1 kez");
    assert.equal(await sayi(s), once);
    // cihaza yazıldı mı (yeniden yüklemeden önce)
    await s.waitForFunction(() => new Promise((r) => {
      const q = indexedDB.open("sigara-sayaci");
      q.onsuccess = () => { const c = q.result.transaction("istekler").objectStore("istekler").count(); c.onsuccess = () => { q.result.close(); r(c.result === 1); }; };
    }));
    await s.reload();
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await s.locator("#istek-say").innerText(), "Bugün 1 kez");
  });

  await adim("son sigarayı geri alma ve silmeyi geri alma", async () => {
    await s.click("#undo");
    assert.equal(await sayi(s), "3");
    await s.click("#toast-act");
    assert.equal(await sayi(s), "4");
    await s.waitForTimeout(250);
  });

  await adim("aralık hedefi: erken basınca 'Hedefe … var' sorusu", async () => {
    await s.goto(ADRES + "#/ayarlar");
    await s.click("label[for=set-aralik]");
    await s.waitForSelector("#set-aralik-dk");
    await s.selectOption("#set-aralik-dk", "30");
    await s.goto(ADRES + "#/sayac");
    await s.waitForSelector("#add:not([disabled])");
    const once = await sayi(s);
    await s.click("#add");
    await s.waitForSelector(".labelbox");
    assert.match(await s.locator("#dlg-title").innerText(), /^Hedefe \d+ dk var$/);
    assert.match(await s.locator("#aralik").innerText(), /^Hedefe \d+ dk var$/);
    await s.click('[data-act="ok"]');
    assert.equal(await sayi(s), once);
    await s.goto(ADRES + "#/ayarlar");
    await s.click("label[for=set-aralik]");
    await s.waitForSelector("#set-aralik-dk", { state: "detached" });
    await s.goto(ADRES + "#/sayac");
    await s.waitForSelector("#add:not([disabled])");
  });

  await adim("azaltma planı: bu haftanın limiti ve diğer markalar aynı oranda", async () => {
    await s.goto(ADRES + "#/ayarlar");
    await s.click('[data-act="plan-ac"]');
    await s.waitForSelector(".plan-adimlar");
    await yatayKaydirmaYok(s, "plan formu");
    await dokunmaAlani(s, "plan formu");
    await s.click('[data-act="pl-bas-inc"]');                  // 8 → 9
    assert.equal(await s.locator("#pl-bas").innerText(), "9");
    await s.screenshot({ path: CIKTI + "05-plan-formu.png" });
    await s.click('[data-act="pl-kaydet"]');
    await s.goto(ADRES + "#/sayac");
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await s.locator("#plan-hafta").innerText(), "Bu hafta: 9");
    assert.equal(await s.locator("#plan-satir").isVisible(), true);
    // bugünün önceki kayıtları limit 8 ile kaydedildi: 4/8 = %50 kullanıldı, kalan 0,5 × 9 = 4
    assert.match(await s.locator("#add-brand").innerText(), /limit\s9$/);
    assert.equal(await s.locator("#pill").innerText(), "4 hakkın kaldı");
    assert.match(await s.locator("#chips").innerText(), /Örnek hafif\s*14/);   // 12 × 9/8 = 13,5 → 14
    await s.screenshot({ path: CIKTI + "05-plan-sayac.png" });
    await s.reload();
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await s.evaluate(() => document.documentElement.classList.contains("plan-var")), true);
    await s.goto(ADRES + "#/ayarlar");
    await s.click('[data-act="plan-ac"]');
    await s.click('[data-act="pl-bitir"]');
    await s.click('[data-act="pl-bitir"]');
    await s.goto(ADRES + "#/sayac");
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await s.locator("#of").innerText(), "/ 8");
    assert.equal(await s.locator("#plan-satir").isVisible(), false);
  });

  await adim("son 2 hak: sarı uyarı", async () => {
    await ekle(s, 2);                   // 6/8
    assert.equal(await s.locator("#pill").innerText(), "Son 2 hakkın kaldı");
    assert.equal(await s.locator("#toast").getAttribute("data-tone"), "warn");
    await s.screenshot({ path: CIKTI + "02-sayac-uyari.png" });
  });

  await adim("limit dolunca paket uyarısı gibi etiket açılıyor", async () => {
    await ekle(s, 2);                   // 8/8
    await s.waitForSelector(".labelbox");
    assert.match(await s.locator("#dlg-title").innerText(), /Günlük limitine ulaştın/);
    await yatayKaydirmaYok(s, "limit etiketi");
    await dokunmaAlani(s, "limit etiketi");
    await s.screenshot({ path: CIKTI + "03-limit-etiketi.png" });
    await s.click('[data-act="ok"]');
  });

  await adim("limit doluyken + : 'Yine de ekle' onayı, aşım gösterimi", async () => {
    await s.click("#add");
    await s.waitForSelector(".labelbox");
    assert.match(await s.locator("#dlg-title").innerText(), /Limitin doldu/);
    await s.click('[data-act="force-add"]');
    assert.equal(await sayi(s), "9");
    assert.equal(await s.locator("#pill").innerText(), "Limit aşıldı · +1");
    await s.waitForTimeout(300);
    await s.screenshot({ path: CIKTI + "04-limit-asildi.png" });
  });

  await adim("ayarlar sayfası, marka formu ve kurulum sayfası 360 px'e sığıyor", async () => {
    await s.click('.altmenu a[data-sekme="ayarlar"]');
    await s.waitForSelector('[data-sayfa="ayarlar"]:not([hidden]) .brows');
    await yatayKaydirmaYok(s, "ayarlar");
    await dokunmaAlani(s, "ayarlar");
    await s.screenshot({ path: CIKTI + "05-ayarlar.png", fullPage: true });
    await s.click('[data-act="new-brand"]');
    await s.waitForSelector("#bf");
    await yatayKaydirmaYok(s, "marka formu");
    await dokunmaAlani(s, "marka formu");
    await s.fill("#bf-name", "Deneme Ultra");
    await s.click('input[name="bf-type"][value="ultra"]', { force: true });
    assert.equal(await s.locator("#bf-limit").innerText(), "14");
    await s.click('[data-act="lim-dec"]');
    await s.screenshot({ path: CIKTI + "06-marka-formu.png" });
    await s.click('#bf button[type="submit"]');
    await s.waitForSelector("#modal", { state: "hidden" });
    assert.match(await s.locator(".brow.on").innerText(), /Deneme Ultra/);
    await s.goto(ADRES + "#/kurulum");
    await s.waitForSelector('[data-sayfa="kurulum"]:not([hidden])');
    await yatayKaydirmaYok(s, "kurulum");
    await dokunmaAlani(s, "kurulum");
    assert.ok(await s.locator("#kur-android.bu-cihaz").count() === 1, "Android kartı öne çıkmadı");
    await s.screenshot({ path: CIKTI + "07-kurulum.png", fullPage: true });
  });

  await adim("karışık marka: yeni seçili marka 13 limitli, kalan hak orana göre", async () => {
    await s.goto(ADRES + "#/sayac");
    await s.waitForSelector("#add:not([disabled])");
    // 9 ağır (9/8 = %113 hak) ; seçili marka 13'lük → aşım 0,125 × 13 ≈ 2 sigara
    assert.match(await s.locator("#of").innerText(), /^%113$/);
    assert.equal(await s.locator("#mixnote").isVisible(), true);
    assert.equal(await s.locator("#pill").innerText(), "Limit aşıldı · +2");
  });

  await adim("eski sürüm yedeğini birleştirme (şema 0)", async () => {
    await s.goto(ADRES + "#/ayarlar");
    await s.click('[data-act="ice-aktar"]');
    await s.setInputFiles("#ia-dosya", FIXTURE);
    await s.waitForSelector(".onizleme");
    assert.match(await s.locator(".onizleme").innerText(), /3 kayıt/);
    assert.match(await s.locator(".onizleme").innerText(), /Eski tarayıcı sürümü/);
    await yatayKaydirmaYok(s, "içe aktarma");
    await s.click(".yapistir summary");
    await dokunmaAlani(s, "içe aktarma");
    await s.screenshot({ path: CIKTI + "08-ice-aktarma.png" });
    await s.click('[data-act="ia-birlestir"]');
    assert.match(await s.locator("#toast-msg").innerText(), /3 kayıt eklendi · 1 marka/);
    const toplam = await s.evaluate(() => new Promise((r) => {
      const q = indexedDB.open("sigara-sayaci");
      q.onsuccess = () => { const c = q.result.transaction("kayitlar").objectStore("kayitlar").count(); c.onsuccess = () => r(c.result); };
    }));
    assert.equal(toplam, 12);
  });

  await adim("yedek al: JSON indiriliyor, geri okunuyor; CSV Excel biçiminde", async () => {
    await s.goto(ADRES + "#/ayarlar");
    await s.waitForSelector('[data-act="yedek-json"]');
    assert.match(await s.locator("#son-yedek").innerText(), /henüz yedek alınmadı/);
    const [indirme] = await Promise.all([s.waitForEvent("download"), s.click('[data-act="yedek-json"]')]);
    assert.match(indirme.suggestedFilename(), /^sigara-sayaci-yedek-\d{4}-\d{2}-\d{2}\.json$/);
    const metin = readFileSync(await indirme.path(), "utf8");
    const g = yedekCoz(metin);
    assert.equal(JSON.parse(metin).sema, SEMA);
    const [kayit, istek] = await s.evaluate(() => new Promise((r) => {
      const q = indexedDB.open("sigara-sayaci");
      q.onsuccess = () => {
        const tx = q.result.transaction(["kayitlar", "istekler"]);
        const a = tx.objectStore("kayitlar").count(), b = tx.objectStore("istekler").count();
        tx.oncomplete = () => { q.result.close(); r([a.result, b.result]); };
      };
    }));
    assert.equal(g.kayitlar.length, kayit);
    assert.equal(g.istekler.length, istek);
    assert.equal(g.atlanan, 0);
    assert.match(await s.locator("#son-yedek").innerText(), /^Son yedek: \d{2}\.\d{2}\.\d{4}\.$/);
    const [csvIndirme] = await Promise.all([s.waitForEvent("download"), s.click('[data-act="yedek-csv"]')]);
    assert.match(csvIndirme.suggestedFilename(), /\.csv$/);
    const csv = readFileSync(await csvIndirme.path(), "utf8");
    assert.ok(csv.startsWith("\uFEFFTür;Tarih;Saat;Sayılan gün;Marka;Günlük limit;Sigara başı (TL);Neden\r\n"));
    assert.equal(csv.trimEnd().split("\r\n").length, 1 + kayit + istek);
    assert.match(csv, /\r\nİstek \(içilmedi\);/);
    // aynı yedeği geri yüklemek hiçbir şeyi çoğaltmaz
    await s.click('[data-act="ice-aktar"]');
    await s.setInputFiles("#ia-dosya", { name: "yedek.json", mimeType: "application/json", buffer: Buffer.from(metin) });
    await s.waitForSelector(".onizleme");
    assert.match(await s.locator(".onizleme").innerText(), /Bu uygulamanın yedeği/);
    await s.click('[data-act="ia-birlestir"]');
    assert.match(await s.locator("#toast-msg").innerText(), /^0 kayıt eklendi/);
  });

  await adim("istatistik sayfası: grafikler, dokunarak okuma, dönem seçimi, 360 px", async () => {
    await s.click('.altmenu a[data-sekme="istatistik"]');
    await s.waitForSelector('[data-sayfa="istatistik"]:not([hidden]) .sg');
    await yatayKaydirmaYok(s, "istatistik");
    await dokunmaAlani(s, "istatistik");
    const okuma = s.locator(".sg-okuma").first();
    assert.match(await okuma.innerText(), /^Bu hafta · \d+(,\d)? sigara\/gün · toplam \d+$/);
    const alan = await s.locator(".sg-alan").first().boundingBox();
    await s.mouse.click(alan.x + 30, alan.y + alan.height / 2);         // en soldaki hafta
    assert.match(await okuma.innerText(), /kayıt yok|sigara\/gün/);
    assert.doesNotMatch(await okuma.innerText(), /^Bu hafta/);
    await s.locator(".sg").first().focus();
    await s.keyboard.press("End");
    assert.match(await okuma.innerText(), /^Bu hafta/);
    await s.click('label:has(input[name="ist-donem"][value="7"])');
    assert.match(await s.locator("#h-saat + .hint").innerText(), /son 7 gün/);
    assert.match(await s.locator(".sg-okuma").nth(2).innerText(), /en sık/);
    await s.locator(".tablo summary").first().click();
    assert.equal(await s.locator(".tablo table").first().isVisible(), true);
    await s.screenshot({ path: CIKTI + "11-istatistik.png", fullPage: true });
    await s.goto(ADRES + "#/ayarlar");
    await s.waitForSelector('[data-sayfa="ayarlar"]:not([hidden]) .brows');
  });

  await adim("destek sayfası (internetsiz): sağlık zaman çizelgesi, kaynak bağlantıları", async () => {
    await s.click('.altmenu a[data-sekme="destek"]');
    await s.waitForSelector('[data-sayfa="destek"]:not([hidden]) .zc-liste');
    await yatayKaydirmaYok(s, "destek");
    await dokunmaAlani(s, "destek");
    assert.match(await s.locator("#zc-gecen").innerText(), /\d+ (dk|sa)/);
    const ilk = s.locator(".zc[data-dk]").first();
    assert.match(await ilk.innerText(), /20 DAKİKA|20 dakika/i);
    assert.match(await ilk.locator(".zc-durum").innerText(), /kaldı|Geçti/);
    assert.equal(await s.locator(".zc.dogrulanamadi").count(), 2);
    assert.equal(await s.locator(".zc.dogrulanamadi .zc-durum").count(), 0);
    const linkler = await s.locator(".zc-kaynak a").evaluateAll((as) => as.map((a) => a.href));
    assert.ok(linkler.length >= 9 && linkler.every((h) => /^https:\/\/(www\.who\.int|www\.saglik\.gov\.tr|alo171\.saglik\.gov\.tr|www\.nhs\.uk|www\.cancer\.gov)\//.test(h)), JSON.stringify(linkler));
    // bırakma desteği: numara metin olarak da yazıyor, arama bağlantısı var
    assert.deepEqual(await s.locator(".hat-no").allInnerTexts(), ["171", "182"]);
    assert.deepEqual(await s.locator('.hat-tel a').evaluateAll((as) => as.map((a) => a.getAttribute("href"))), ["tel:171", "tel:182"]);
    assert.ok(await s.locator(".belirtiler > div").count() >= 6);
    assert.ok((await s.locator(".kaynaklar li").count()) >= 5);
    await s.screenshot({ path: CIKTI + "12-destek.png", fullPage: true });
    await s.goto(ADRES + "#/ayarlar");
    await s.waitForSelector('[data-sayfa="ayarlar"]:not([hidden]) .brows');
  });

  await adim("rehber (internetsiz): üç sayfa, arama, filtre, kaynaklar", async () => {
    await s.click('.altmenu a[data-sekme="rehber"]');
    await s.waitForSelector('[data-sayfa="rehber"]:not([hidden]) .rh-ana');
    assert.equal(await s.locator('.altmenu a[aria-current="page"]').getAttribute("data-sekme"), "rehber");
    await yatayKaydirmaYok(s, "rehber");
    await dokunmaAlani(s, "rehber");
    await s.screenshot({ path: CIKTI + "13-rehber.png" });

    // Sigaralar: şirket → marka → çeşit; katran/nikotin/CO ve fiyat "Doğrulanamadı"
    await s.click('.rh-kart[href="#/rehber/sigaralar"]');
    await s.waitForSelector("#rh-q");
    assert.match(await s.title(), /^Sigaralar · Rehber/);
    assert.equal(await s.locator("#rh-sayi").innerText(), "255 çeşit gösteriliyor");
    await yatayKaydirmaYok(s, "sigaralar");
    await dokunmaAlani(s, "sigaralar");
    await s.fill("#rh-q", "MARLBORO touch");
    assert.match(await s.locator("#rh-sayi").innerText(), /^\d+ çeşit/);
    const gorunen = await s.locator(".rh-cesit:visible > summary span").allInnerTexts();
    assert.ok(gorunen.length > 0 && gorunen.every((x) => /^Marlboro Touch/.test(x)), JSON.stringify(gorunen));
    await s.fill("#rh-q", "zzqq");
    assert.equal(await s.locator("#rh-yok").isVisible(), true);
    await s.fill("#rh-q", "");
    await s.selectOption("#rh-filtre", { label: "Philip Morris Tütün Mamulleri Sanayi ve Ticaret AŞ." });
    assert.equal(await s.locator(".rh-sirket:visible").count(), 1);
    const cesit = s.locator(".rh-cesit:visible").first();
    await cesit.locator("> summary").click();
    await cesit.locator(".rh-ic dl").waitFor();   // içerik açılınca doldurulur
    const ic = await cesit.locator(".rh-ic").innerText();
    for (const alan of ["Renk kodu", "Filtre tipi", "Kapsül", "Tütün harmanı", "Güncel fiyat", "Katran (mg)", "Nikotin (mg)", "Karbon monoksit (mg)"]) {
      assert.match(ic, new RegExp(alan.replace(/[()]/g, "\\$&") + "\\s*Doğrulanamadı"), alan);
    }
    assert.match(ic, /Paketteki adet\s*20/);
    await yatayKaydirmaYok(s, "sigara çeşidi");
    await dokunmaAlani(s, "sigara çeşidi");
    await cesit.scrollIntoViewIfNeeded();
    await s.screenshot({ path: CIKTI + "14-rehber-sigaralar.png" });

    // Zararlı maddeler: IARC grubuna göre filtre
    await s.click('.rh-sekmeler a[href="#/rehber/zararli"]');
    await s.waitForSelector('.rh-sekmeler a[href="#/rehber/zararli"][aria-current="page"]');
    assert.equal(await s.locator("#rh-sayi").innerText(), "20 madde gösteriliyor");
    await s.selectOption("#rh-filtre", "1");
    const rozetler = await s.locator(".rh-madde:visible .rozet").allInnerTexts();
    assert.ok(rozetler.length >= 10 && rozetler.every((r) => r === "IARC Grup 1"), JSON.stringify(rozetler));
    await s.fill("#rh-q", "polonyum");
    assert.equal(await s.locator(".rh-madde:visible").count(), 1);
    await s.locator(".rh-madde:visible > summary").click();
    assert.match(await s.locator(".rh-madde[open]").innerText(), /Dumanda nereden gelir\?/);
    await yatayKaydirmaYok(s, "zararlı maddeler");
    await dokunmaAlani(s, "zararlı maddeler");
    await s.screenshot({ path: CIKTI + "15-rehber-zararli.png" });

    // Çakmaklar: bölüm filtresi, fiyat yazılmıyor
    await s.click('.rh-sekmeler a[href="#/rehber/cakmaklar"]');
    await s.waitForSelector('.rh-sekmeler a[href="#/rehber/cakmaklar"][aria-current="page"]');
    await s.selectOption("#rh-filtre", "markalar");
    assert.equal(await s.locator("#rh-sayi").innerText(), "12 kayıt gösteriliyor");
    await s.fill("#rh-q", "zippo");
    await s.locator(".rh-kayit:visible > summary").first().click();
    assert.match(await s.locator(".rh-kayit[open]").innerText(), /Türkiye fiyat aralığı\s*Doğrulanamadı/);
    await s.fill("#rh-q", "");
    await s.selectOption("#rh-filtre", "pazar");
    assert.equal(await s.locator("#rh-sayi").innerText(), "2 kayıt gösteriliyor");
    const pazar = await s.locator('.rh-bolumler[data-bolum="pazar"]').innerText();
    assert.match(pazar, /KKK, Blogger, King, Joy, Blue, Seal ve Match/);
    assert.match(pazar, /Doğrulanamadı:/);
    assert.match(pazar, /Dış ticaret verisine göre/);
    await s.locator('.rh-bolumler[data-bolum="pazar"]').evaluate((el) => el.scrollIntoView({ block: "start" }));
    await s.screenshot({ path: CIKTI + "16b-rehber-cakmak-pazari.png" });
    await s.selectOption("#rh-filtre", "markalar");
    await s.fill("#rh-q", "zippo");
    await yatayKaydirmaYok(s, "çakmaklar");
    await dokunmaAlani(s, "çakmaklar");
    await s.screenshot({ path: CIKTI + "16-rehber-cakmaklar.png" });

    // Tarafsızlık: görsel yok; bağlantıların hepsi kaynak (https), kaynak listesinde tarih var
    assert.equal(await s.locator('[data-sayfa="rehber"] img').count(), 0);
    const linkler = await s.locator('[data-sayfa="rehber"] a[target="_blank"]').evaluateAll((as) => as.map((a) => a.href));
    assert.ok(linkler.length >= 10 && linkler.every((h) => h.startsWith("https://")), JSON.stringify(linkler.slice(0, 5)));
    assert.match(await s.locator(".kaynaklar li").first().innerText(), /erişim: \d{2}\.\d{2}\.\d{4}/);
  });

  await adim("marka formu: 'Listeden seç' yalnızca adı ve adedi dolduruyor", async () => {
    await s.goto(ADRES + "#/ayarlar");
    await s.waitForSelector('[data-sayfa="ayarlar"]:not([hidden]) .brows');
    await s.click('[data-act="new-brand"]');
    await s.waitForSelector("#bf");
    await s.click('input[name="bf-type"][value="ultra"]', { force: true });
    await s.fill("#bf-fiyat", "150");
    await s.fill("#bf-adet", "25");
    await s.click('[data-act="bf-liste"]');
    await s.waitForSelector(".ms-liste");
    await yatayKaydirmaYok(s, "listeden seç");
    await dokunmaAlani(s, "listeden seç");
    await s.fill("#ms-q", "PARLİAMENT aqua");   // Türkçe büyük harf ve İ/I farkı gözetilmez
    const secenekler = await s.locator(".ms-sec:visible").allInnerTexts();
    assert.ok(secenekler.length > 0 && secenekler.every((x) => /^Parliament Aqua/.test(x)), JSON.stringify(secenekler));
    await s.screenshot({ path: CIKTI + "17-listeden-sec.png" });
    const ilk = secenekler[0].split("\n")[0];
    await s.locator(".ms-sec:visible").first().click();
    await s.waitForSelector("#bf");
    assert.equal(await s.inputValue("#bf-name"), ilk);
    assert.equal(await s.inputValue("#bf-adet"), "20");
    assert.equal(await s.inputValue("#bf-fiyat"), "150");
    assert.equal(await s.locator('input[name="bf-type"][value="ultra"]').isChecked(), true);
    await s.click('#bf [data-act="back"]');
    await s.waitForSelector("#modal", { state: "hidden" });
  });

  await adim("koyu tema", async () => {
    await s.click('input[name="set-tema"][value="koyu"]', { force: true });
    await s.goto(ADRES + "#/sayac");
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await s.evaluate(() => document.documentElement.dataset.theme), "dark");
    await s.screenshot({ path: CIKTI + "09-koyu-tema.png" });
    await s.goto(ADRES + "#/ayarlar");
    await s.click('input[name="set-tema"][value="sistem"]', { force: true });
  });

  await adim("yeni sürüm: 'Yeni sürüm hazır' çıkıyor, yenileyince kayıtlar duruyor", async () => {
    await bag.setOffline(false);
    await s.goto(ADRES + "#/sayac");
    await s.waitForSelector("#add:not([disabled])");
    const once = await sayi(s);
    durum.surum = "test-2";
    await s.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update(); });
    await s.waitForSelector("#guncelleme:not([hidden])", { timeout: 15000 });
    await s.screenshot({ path: CIKTI + "10-yeni-surum.png" });
    await Promise.all([s.waitForEvent("load", { timeout: 15000 }), s.click("#guncelleme-btn")]);
    await s.waitForSelector("#add:not([disabled])");
    assert.equal(await sayi(s), once);
    const surum = await s.evaluate(() => new Promise((r) => {
      const ch = new MessageChannel();
      ch.port1.onmessage = (e) => r(e.data);
      navigator.serviceWorker.controller.postMessage({ tip: "SURUM" }, [ch.port2]);
    }));
    assert.equal(surum, "test-2");
    const onbellekler = await s.evaluate(() => caches.keys());
    assert.deepEqual(onbellekler, ["sigara-sayaci-test-2"]);
  });

  await adim("konsolda hata yok", async () => { assert.deepEqual(konsol, []); });
  await bag.close();

  console.log("iPhone görünümü");
  const ibag = await tarayici.newContext(Object.assign({}, ayar, { userAgent: IPHONE_UA, viewport: { width: 375, height: 812 } }));
  const i = await ibag.newPage();
  await adim("iPhone'da kurulum sayfası Safari adımlarını öne alıyor", async () => {
    await i.goto(ADRES + "#/kurulum");
    await i.waitForSelector('[data-sayfa="kurulum"]:not([hidden])');
    assert.equal(await i.evaluate(() => document.querySelector("#kur-adimlar").firstElementChild.id), "kur-ios");
    assert.equal(await i.locator("#kur-ios.bu-cihaz").count(), 1);
  });
  await ibag.close();

  console.log("Eski sürümden otomatik taşıma ve localStorage yedeği");
  const lbag = await tarayici.newContext(ayar);
  const fixtureMetni = (await import("node:fs")).readFileSync(FIXTURE, "utf8");
  await lbag.addInitScript((veri) => {
    if (!sessionStorage.getItem("kuruldu")) { sessionStorage.setItem("kuruldu", "1"); localStorage.setItem("sigara-sayaci-v1", veri); }
  }, fixtureMetni);
  const l = await lbag.newPage();
  await adim("aynı adreste eski sürümün kayıtları açılışta taşınıyor", async () => {
    await l.goto(ADRES);
    await l.waitForSelector("#add:not([disabled])");
    assert.match(await l.locator("#toast-msg").innerText(), /3 eski kayıt bu uygulamaya taşındı/);
    const kalan = await l.evaluate(() => [localStorage.getItem("sigara-sayaci-v1"), !!localStorage.getItem("sigara-sayaci-v1-tasindi")]);
    assert.deepEqual(kalan, [null, true]);
    await l.reload();
    await l.waitForSelector("#add:not([disabled])");
    assert.equal(await l.locator("#toast").isVisible(), false); // ikinci kez taşınmaz
  });
  await lbag.close();

  console.log("Ana ekran kısayolları (koyu tema)");
  const kbag = await tarayici.newContext(Object.assign({}, ayar, { colorScheme: "dark" }));
  const k = await kbag.newPage();
  const kkonsol = [];
  k.on("console", (m) => { if (m.type() === "error") kkonsol.push(m.text()); });
  k.on("pageerror", (e) => kkonsol.push(String(e)));
  const kHash = () => k.evaluate(() => location.hash);
  await adim("kısayol 'Sigara içtim': açılışta bir kez ekliyor, adres sayaca dönüyor", async () => {
    await k.goto(ADRES + "#/ekle");
    await k.waitForSelector("#add:not([disabled])");
    await k.waitForFunction(() => document.querySelector("#cnt").innerText === "1");
    assert.equal(await kHash(), "#/sayac");
    assert.equal(await k.locator("#neden").isVisible(), true);   // varsayılan: "Neden içtin?" sorusu çıkar
    await yatayKaydirmaYok(k, "kısayol");
    await k.screenshot({ path: CIKTI + "18-kisayol-ekle.png" });
    await k.reload();
    await k.waitForSelector("#add:not([disabled])");
    assert.equal(await sayi(k), "1");             // yenileyince ikinci kez eklenmez
  });
  await adim("kısayol: az önce eklendiyse soruyor (yanlışlıkla iki dokunuş)", async () => {
    await k.evaluate(() => { location.hash = "#/ekle"; });
    await k.waitForSelector(".labelbox");
    assert.equal(await k.locator("#dlg-title").innerText(), "Az önce eklendi");
    assert.match(await k.locator(".lb-text").innerText(), /Son sigarayı \d+ sn önce/);
    assert.equal(await kHash(), "#/sayac");
    await yatayKaydirmaYok(k, "az önce sorusu");
    await dokunmaAlani(k, "az önce sorusu");
    await k.waitForTimeout(400);                  // açılış animasyonu bitsin
    await k.screenshot({ path: CIKTI + "18b-kisayol-az-once.png" });
    await k.click('[data-act="ok"]');
    assert.equal(await sayi(k), "1");
    await k.evaluate(() => { location.hash = "#/ekle"; });
    await k.waitForSelector(".labelbox");
    await k.click('[data-act="force-add"]');
    assert.equal(await sayi(k), "2");
  });
  await adim("kısayol 'İstek geldi, içmedim': kaydediyor, sayacı değiştirmiyor", async () => {
    await k.goto(ADRES + "#/rehber");
    await k.waitForSelector('[data-sayfa="rehber"]:not([hidden])');
    await k.evaluate(() => { location.hash = "#/istek"; });
    await k.waitForSelector('[data-sayfa="sayac"]:not([hidden])');
    await k.waitForFunction(() => document.querySelector("#istek-say").innerText === "Bugün 1 kez");
    assert.equal(await sayi(k), "2");
    assert.equal(await kHash(), "#/sayac");
    await k.evaluate(() => { location.hash = "#/istek"; });
    await k.waitForSelector(".labelbox");
    assert.match(await k.locator(".lb-text").innerText(), /içmedim/);
    await k.click('[data-act="force-istek"]');
    assert.equal(await k.locator("#istek-say").innerText(), "Bugün 2 kez");
  });
  await adim("kısayol: konsolda hata yok", async () => { assert.deepEqual(kkonsol, []); });
  await kbag.close();

  const nbag = await tarayici.newContext(ayar);
  await nbag.addInitScript(() => { Object.defineProperty(window, "indexedDB", { value: undefined, configurable: true }); });
  const n = await nbag.newPage();
  await adim("IndexedDB yoksa localStorage'a kaydediyor", async () => {
    await n.goto(ADRES);
    await n.waitForSelector("#add:not([disabled])");
    await ekle(n, 2);
    await n.reload();
    await n.waitForSelector("#add:not([disabled])");
    assert.equal(await sayi(n), "2");
    const raw = await n.evaluate(() => JSON.parse(localStorage.getItem("sigara-sayaci-veri")));
    assert.equal(raw.sema, SEMA);
    assert.equal(raw.kayitlar.length, 2);
  });
  await nbag.close();

  await tarayici.close();
  sunucu.close();
  console.log("\n" + gecen + " adım geçti, " + hatalar.length + " adım başarısız");
  if (hatalar.length) process.exit(1);
}

ana().catch((e) => { console.error(e); process.exit(1); });
