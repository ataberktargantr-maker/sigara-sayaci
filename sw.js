// Service worker: uygulama dosyalarını telefona indirir ve internetsiz çalıştırır.
// Yalnızca dosya önbelleğini yönetir; kayıtlara (IndexedDB) hiç dokunmaz.
// SURUM her yayında GitHub Actions tarafından damgalanır; değişince tarayıcı yeni sürümü indirir.

const SURUM = "__SURUM__";
const ONEK = "sigara-sayaci-";
const ONBELLEK = ONEK + SURUM;

// Ön belleğe alınacak dosyalar. tests/unit/pwa.test.js bu listenin eksiksiz olduğunu denetler.
const DOSYALAR = [
  "index.html",
  "manifest.webmanifest",
  "css/app.css",
  "js/app.js",
  "js/durum.js",
  "js/store.js",
  "js/guncelleme.js",
  "js/surum.js",
  "js/core/limit.js",
  "js/core/ayarlar.js",
  "js/core/yedek.js",
  "js/core/para.js",
  "js/core/plan.js",
  "js/core/etiketler.js",
  "js/core/istatistik.js",
  "js/core/disa.js",
  "js/core/arama.js",
  "js/core/anahtarlar.js",
  "js/ui/ortak.js",
  "js/ui/sayac.js",
  "js/ui/ayarlar.js",
  "js/ui/kurulum.js",
  "js/ui/grafik.js",
  "js/ui/istatistik.js",
  "js/ui/destek.js",
  "js/ui/kaynak.js",
  "js/ui/rehber.js",
  "js/ui/gecmis.js",
  "js/veri.js",
  "data/saglik.json",
  "data/destek.json",
  "data/sigaralar.json",
  "data/zararli.json",
  "data/cakmaklar.json",
  "fonts/instrument-sans-latin.woff2",
  "fonts/instrument-sans-latin-ext.woff2",
  "fonts/sofia-sans-extra-condensed-latin.woff2",
  "fonts/sofia-sans-extra-condensed-latin-ext.woff2",
  "icons/favicon.svg",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-192.png",
  "icons/maskable-512.png",
  "icons/apple-touch-icon.png",
  "icons/kisayol-ekle-96.png",
  "icons/kisayol-ekle-192.png",
  "icons/kisayol-istek-96.png",
  "icons/kisayol-istek-192.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const c = await caches.open(ONBELLEK);
    // HTTP önbelleğini atla: her dosyanın bu sürüme ait kopyası alınsın.
    await c.addAll(DOSYALAR.map((u) => new Request(u, { cache: "reload" })));
  })());
  // Bilerek skipWaiting yok: yeni sürüm, kullanıcı "Yenile"ye dokunana kadar bekler.
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const adlar = await caches.keys();
    await Promise.all(adlar.filter((a) => a.startsWith(ONEK) && a !== ONBELLEK).map((a) => caches.delete(a)));
    await self.clients.claim();
  })());
});

self.addEventListener("message", (event) => {
  const d = event.data || {};
  if (d.tip === "BEKLEMEYI_ATLA") self.skipWaiting();
  else if (d.tip === "SURUM" && event.ports && event.ports[0]) event.ports[0].postMessage(SURUM);
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    // Uygulama tek sayfa: her gezinmede önbellekteki index.html.
    event.respondWith((async () => {
      const c = await caches.open(ONBELLEK);
      const kabuk = await c.match("index.html");
      if (kabuk) return kabuk;
      try { return await fetch(req); }
      catch (e) { return new Response("Çevrimdışı", { status: 503, headers: { "Content-Type": "text/plain; charset=utf-8" } }); }
    })());
    return;
  }

  event.respondWith((async () => {
    const c = await caches.open(ONBELLEK);
    const hit = await c.match(req, { ignoreSearch: true });
    if (hit) return hit;
    try { return await fetch(req); }
    catch (e) { return new Response("", { status: 504 }); }
  })());
});
