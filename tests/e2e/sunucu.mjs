// GitHub Pages'i taklit eden yerel sunucu: uygulamayı /sigara-sayaci/ altında yayınlar.
// Sürüm damgası (__SURUM__) çalışırken değiştirilebilir; güncelleme akışı testi bunu kullanır.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const KOK = fileURLToPath(new URL("../../", import.meta.url));
const ONEK = "/sigara-sayaci/";
const TURLER = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8", ".webmanifest": "application/manifest+json; charset=utf-8",
  ".png": "image/png", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".txt": "text/plain; charset=utf-8"
};

export function baslat(port = 0, surum = "test-1") {
  const durum = { surum };
  const sunucu = createServer(async (req, res) => {
    const url = new URL(req.url, "http://x");
    if (url.pathname === "/__surum") { durum.surum = url.searchParams.get("v") || durum.surum; res.end(durum.surum); return; }
    if (url.pathname === "/" || url.pathname === "/sigara-sayaci") { res.writeHead(301, { Location: ONEK }); res.end(); return; }
    if (!url.pathname.startsWith(ONEK)) { res.writeHead(404); res.end(); return; }
    let yol = decodeURIComponent(url.pathname.slice(ONEK.length)) || "index.html";
    if (yol.endsWith("/")) yol += "index.html";
    const dosya = normalize(join(KOK, yol));
    if (!dosya.startsWith(KOK) || /(^|\/)(\.git|tests|tools|node_modules)(\/|$)/.test(yol)) { res.writeHead(404); res.end(); return; }
    try {
      let veri = await readFile(dosya);
      if (yol === "sw.js" || yol === "js/surum.js") veri = Buffer.from(veri.toString("utf8").replaceAll("__SURUM__", durum.surum));
      res.writeHead(200, { "Content-Type": TURLER[extname(dosya)] || "application/octet-stream", "Cache-Control": "max-age=600" });
      res.end(veri);
    } catch (e) { res.writeHead(404); res.end("yok"); }
  });
  return new Promise((r) => sunucu.listen(port, "127.0.0.1", () => r({ sunucu, durum, port: sunucu.address().port })));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT || 8080);
  baslat(port, "yerel").then(({ port }) => console.log("http://127.0.0.1:" + port + ONEK));
}
