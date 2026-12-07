// data/ altındaki bilgi dosyalarını yükler. Dosyalar service worker ile telefona indirilir; internetsiz de açılır.

const onbellek = new Map();

export function veriYukle(ad) {
  if (!onbellek.has(ad)) {
    const p = fetch("data/" + ad + ".json").then((r) => {
      if (!r.ok) throw new Error(ad + ": " + r.status);
      return r.json();
    });
    onbellek.set(ad, p);
    p.catch(() => onbellek.delete(ad));   // bir dahaki açılışta yeniden denensin
  }
  return onbellek.get(ad);
}
