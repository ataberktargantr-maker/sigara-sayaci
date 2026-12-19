// localStorage anahtarları tek yerde. Kayıtların kendisi IndexedDB'dedir; burada yalnızca küçük işaretler ve
// IndexedDB açılamazsa kullanılan yedek kopya durur. index.html'deki ilk boyama betiği modül yükleyemediği için
// TEMA, KUR_BANDI, ORNEK ve PLAN anahtarlarını orada da yazar (tests/unit/pwa.test.js ikisinin aynı olduğunu denetler).
// Anahtarlar telefondaki verinin adıdır: değiştirilmez, yalnızca eklenir.

export const ANAHTAR = {
  VERI: "sigara-sayaci-veri",              // IndexedDB yoksa kayıtların kendisi (store.js)
  ESKI_VERI: "sigara-sayaci-v1",           // eski tarayıcı sürümünün kayıtları (store.js taşır)
  TEMA: "sigara-sayaci-tema",              // açılışta beyaz parlama olmasın
  KUR_BANDI: "sigara-sayaci-kur-bandi",    // "Telefona kur" bandı kapatıldı mı
  ORNEK: "sigara-sayaci-ornek",            // örnek markalar duruyor mu (açılışta içerik kaymasın)
  PLAN: "sigara-sayaci-plan",              // azaltma planı var mı (açılışta içerik kaymasın)
  SON_YEDEK: "sigara-sayaci-son-yedek",    // son JSON yedeğinin zamanı (ISO)
  YEDEK_ERTELE: "sigara-sayaci-yedek-ertele" // yedek hatırlatması bu zamana kadar gösterilmez (ISO)
};

/** localStorage'dan okur; tarayıcı izin vermiyorsa null. */
export function lsOku(k) {
  try { return localStorage.getItem(k); } catch (e) { return null; }
}

/** localStorage'a yazar; yazamazsa sessizce geçer (bu işaretler kaybolsa da veri kaybolmaz). */
export function lsYaz(k, v) {
  try { localStorage.setItem(k, v); } catch (e) {}
}
