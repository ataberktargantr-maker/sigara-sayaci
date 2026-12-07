// Service worker kaydı ve "Yeni sürüm hazır" akışı.
// Yeni sürüm arka planda indirilir ve bekler; kullanıcı "Yenile"ye dokununca devreye girer.
// Veriler IndexedDB'de olduğu için güncelleme kayıtlara dokunmaz.

export function swKaydet({ hazir, oncesi }) {
  if (!("serviceWorker" in navigator)) return null;
  let istendi = false, yenileniyor = false;

  navigator.serviceWorker.addEventListener("controllerchange", () => {
    // İlk kurulumda da controllerchange gelir; yalnızca kullanıcı istediyse yenile.
    if (!istendi || yenileniyor) return;
    yenileniyor = true;
    location.reload();
  });

  const bildir = (w) => {
    hazir(async () => {
      istendi = true;
      try { if (oncesi) await oncesi(); } catch (e) {}
      w.postMessage({ tip: "BEKLEMEYI_ATLA" });
    });
  };

  return navigator.serviceWorker.register("sw.js").then((reg) => {
    if (reg.waiting && navigator.serviceWorker.controller) bildir(reg.waiting);
    reg.addEventListener("updatefound", () => {
      const w = reg.installing;
      if (!w) return;
      w.addEventListener("statechange", () => {
        if (w.state === "installed" && navigator.serviceWorker.controller) bildir(w);
      });
    });
    const denetle = () => { reg.update().catch(() => {}); };
    document.addEventListener("visibilitychange", () => { if (!document.hidden) denetle(); });
    setInterval(denetle, 60 * 60 * 1000);
    return reg;
  }).catch(() => null);
}
