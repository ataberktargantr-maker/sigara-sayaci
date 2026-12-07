# Sigara Sayacı

Günlük sigara limitini takip eden, telefona kurulabilen ve internetsiz çalışan kişisel sayaç.
Kayıtlar yalnızca telefonda tutulur. Sunucu, hesap, analitik ve reklam yoktur.

Adres: https://ataberktargantr-maker.github.io/sigara-sayaci/

## Telefona kurulum

İlk açılışta uygulama gereken her şeyi telefona indirir. Sonra uçak modunda da açılır ve sayar.

### Android · Chrome

1. Adresi **Chrome**'da aç.
2. Sağ üstteki **⋮** menüsüne dokun.
3. **Uygulamayı yükle**'ye dokun. Bazı sürümlerde bu seçeneğin adı **Ana ekrana ekle**'dir.
4. **Yükle** ile onayla. Simge ana ekrana ve uygulama listesine gelir.

Chrome kurulum önerisi sunarsa uygulamanın içinde de **Kur** düğmesi çıkar.

### iPhone · Safari

1. Adresi **Safari**'de aç.
2. **Paylaş** düğmesine dokun (yukarı oklu kare). Safari'nin yeni sürümlerinde önce alttaki **•••** düğmesine dokunman gerekebilir.
3. Listeyi kaydırıp **Ana Ekrana Ekle**'yi seç. Web uygulaması olarak açma seçeneği varsa açık bırak.
4. Sağ üstteki **Ekle**'ye dokun.

**Önemli:** iPhone'da Safari'de girilen kayıtlar ana ekrandaki uygulamaya geçmez; ikisi ayrı depolama kullanır.
Önce kur, sonra kullan.

Aynı adımlar uygulamada **Ayarlar → Telefona kur** ekranında da var.

## Güncelleme

Yeni sürüm yayınlanınca uygulama bunu arka planda indirir ve üstte "Yeni sürüm hazır" yazar.
**Yenile**'ye dokununca yeni sürüm açılır. Kayıtlar IndexedDB'de durduğu için güncelleme onlara dokunmaz.

## Eski tarayıcı sürümünden kayıtları taşıma

Eski sürümün verileri başka bir adreste durduğu için kendiliğinden gelmez:

1. Eski sürümden kayıtlarını JSON olarak dışa aktar.
2. Bu uygulamada **Ayarlar → Yedekten geri yükle**'ye dokun, dosyayı seç ya da metni yapıştır.
3. **Birleştir**'e dokun.

## Gizlilik

- Kayıtlar ve marka adları yalnızca telefonda tutulur: önce IndexedDB, o yoksa localStorage.
- Uygulama hiçbir dış adrese istek göndermez; fontlar da depodadır.
- Kişisel veriler (yedekler, CSV dosyaları) bu depoya girmez; `.gitignore` bunları dışarıda bırakır.

## Geliştirme

Derleme adımı yoktur: düz HTML, CSS ve JavaScript (ES modülleri).

```
index.html               uygulama kabuğu
manifest.webmanifest     kurulum bilgileri
sw.js                    service worker: dosyaları önbelleğe alır, internetsiz çalıştırır
css/app.css
js/app.js                başlatma, sayfa geçişleri, tema, güncelleme bildirimi
js/durum.js              bellekteki durum ve veri işlemleri
js/store.js              IndexedDB / localStorage, veri şeması yükseltmeleri
js/guncelleme.js         "Yeni sürüm hazır" akışı
js/core/                 saf hesaplar (limit, ayarlar, yedek biçimi); birim testleri bunları çağırır
js/ui/                   sayfalar
fonts/                   Sofia Sans Extra Condensed ve Instrument Sans (SIL OFL 1.1)
icons/                   192 ve 512 px ikonlar (normal ve maskable), iPhone ikonu
tests/unit/              birim testleri (node --test, ek paket gerekmez)
tests/e2e/               Playwright ile telefon görünümünde uçtan uca denetim
tests/fixtures/          sahte veriyle her yedek şemasından bir örnek
tools/ikonlar.cjs        ikonları üretir
```

Komutlar:

```bash
npm test
```

```bash
npm run test:e2e
```

```bash
npm run sunucu
```

`npm run sunucu` uygulamayı GitHub Pages'teki gibi `http://127.0.0.1:8080/sigara-sayaci/` adresinde açar.
`test:e2e` için Playwright ve Chromium kurulu olmalı.

### Kurallar

- **Yedek şeması:** `js/core/yedek.js` içindeki `SEMA` her biçim değişikliğinde bir artar ve `YUKSELT`'e bir adım eklenir.
  Eski adımlar ve `tests/fixtures/` altındaki eski şema örnekleri silinmez; eski yedekler her zaman içe aktarılabilmelidir.
- **Service worker listesi:** Yeni bir dosya eklenince `sw.js` içindeki `DOSYALAR` listesine de eklenir.
  `tests/unit/pwa.test.js` eksik dosyayı yakalar.
- **Sürüm:** `__SURUM__` yer tutucusu yayın sırasında damgalanır; elle değiştirilmez.

### Yayın

`main` dalına gelen her değişiklikte `.github/workflows/pages.yml` testleri çalıştırır ve siteyi GitHub Pages'te yayınlar.
Depo ayarlarında **Settings → Pages → Source: GitHub Actions** seçili olmalıdır.
