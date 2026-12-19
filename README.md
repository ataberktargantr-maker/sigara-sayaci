# Sigara Sayacı

Günlük sigara limitini takip eden, telefona kurulabilen ve internetsiz çalışan kişisel sayaç.
Kayıtlar yalnızca telefonda tutulur. Sunucu, hesap, analitik ve reklam yoktur.

Adres: https://ataberktargantr-maker.github.io/sigara-sayaci/

## Neler var

- **Sayaç:** markalar (Ağır/Orta/Hafif/Ultra hafif), günlük limit, kalan hak, uyarılar, geri alma.
- **Kayıtları düzelt:** unutulan sigarayı saatiyle ekleme, kaydın saatini düzeltme, önceki günlerin kaydını
  silme (sayaçta "Bugün" kartının altında ve Ayarlar → Kayıt'ta).
- **Harcama:** markaya paket fiyatı ve adet yazılırsa sayaçta bugünün tutarı; İstatistik'te bugün, bu hafta,
  bu ay ve tüm zamanlar, limit altında kalınan günlerde cepte kalan para. Her kayıt o anki fiyatı saklar;
  fiyat girilmeden önce eklenen kayıtlara, fiyat ilk kez yazılınca ya da değişince o ana kadarki fiyat yazılır,
  böylece fiyat değişse de geçmiş ayların harcaması değişmez.
- **Aralık hedefi:** iki sigara arasında en az süre; erken basınca "Hedefe 18 dk var" diye sorar.
- **Kademeli azaltma planı:** başlangıç ve hedef limit, "her N haftada 1 azalsın". Plan kurulduğu andaki
  markaya bağlanır; diğer markalar aynı oranla ölçeklenir. Ana ekranda "Bu hafta: 9".
  **Hedef: bırakmak** seçilirse limit 0'a iner; son adımın günü bırakma günüdür, o günden sonra her sigara limiti aşar.
  Plan açıkken marka formu, limitin plandan geldiğini yazar. Planın bağlı olduğu marka silinirse plan formu bunu söyler;
  kaydedince plan seçili markaya bağlanır.
- **Neden içtin?** Her kayıttan sonra isteğe bağlı tek dokunuşluk etiket (kahve, stres…). Soru açıkken
  bildirimler ekranın üstünde çıkar, sorunun üstüne binmez.
- **İstek geldi, içmedim:** direnilen istekleri sayar; aynı etiketlerle "İsteği ne getirdi?" diye sorar.
- **İstatistik:** limit içinde seri, harcama, haftalık ve aylık ortalama, saatlere göre dağılım, en sık nedenler,
  direnilen anlar.
- **Destek:** son sigaradan bu yana geçen süreye göre sağlık zaman çizelgesi, ALO 171 ve sigara bırakma
  poliklinikleri, yoksunluk belirtileri. Her bilgi kaynaklıdır (bkz. "Bilgi kaynakları").
- **Rehber:** tarafsız bilgi sayfaları; arama ve filtre var.
  - *Sigaralar:* Türkiye'de satış belgesi olan sigaralar (şirket → marka → çeşit), yasal üst sınırlar,
    pakette yazanlar, makine ölçümü ve "light" hakkında bilgi. Marka formunda **Listeden seç** bu listeyi kullanır;
    yalnızca adı ve paketteki adedi doldurur.
  - *Zararlı maddeler:* dumandaki maddeler (FDA HPHC, IARC grubu), nikotinin yarı ömrü, pasif içicilik,
    ısıtılmış tütün ve e-sigara karşılaştırması.
  - *Çakmaklar:* türler, markalar, Türkiye pazarı (2007 tarihli gazete yazısı ve 2024 dış ticaret verisi), çocuk kilidi standartları, uçakta taşıma,
    gaz doldurma.
- **Yedek:** JSON yedek (geri yüklenir) ve Excel için CSV. Son yedekten (hiç yoksa ilk kayıttan) 30 gün geçince
  sayaçta küçük bir hatırlatma çıkar (kapatılırsa bir hafta gizlenir) ve Ayarlar'ın Yedek bölümünde not durur.
- **Yeni gün başlangıcı** (Ayarlar → Genel) değişince kayıtların günü yeni saate göre yeniden hesaplanır.

## Bildirimler hakkında

Uygulama içi uyarılar (sarı uyarı, limit etiketi, ses ve titreşim, aralık hedefi) uygulama açıkken çalışır.
Uygulama kapalıyken bildirim gönderilmez, çünkü:

- **Web Push** bir sunucu gerektirir; bu uygulamada sunucu yoktur ve veriler cihazdan çıkmaz.
- **Periodic Background Sync** yalnızca kurulu uygulamada ve Android Chrome'da vardır; ne zaman çalışacağına
  tarayıcı karar verir (saatler gecikebilir), iPhone'da yoktur. Güvenilir bir hatırlatıcı olmadığı için eklenmedi.
- **Zamanlanmış bildirim** (Notification Triggers) tarayıcılarda yayına girmedi.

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

### Ana ekrana tek dokunuş tuşu (Android)

Web uygulamaları ana ekrana pencere öğesi (widget) koyamaz. Bunun yerine iki kısayol var:

1. Ana ekrandaki **Sigara Sayacı** simgesine basılı tut.
2. Listede **Sigara içtim** ve **İstek geldi, içmedim** çıkar. Dokununca uygulama açılır ve kaydı hemen ekler.
3. Ayrı tuş istersen satırı basılı tutup ana ekrana sürükle.

Son kayıt 1 dakikadan yeniyse uygulama eklemeden önce sorar; yanlışlıkla iki kez dokunmaya karşı.
Limit ve aralık soruları normal düğmedeki gibi çalışır.
iPhone bu kısayolları desteklemiyor.
Kısayollar ve yeni simge, Chrome uygulamayı güncelleyince gelir; bu bir gün sürebilir.

## Güncelleme

Yeni sürüm yayınlanınca uygulama bunu arka planda indirir ve üstte "Yeni sürüm hazır" yazar.
**Yenile**'ye dokununca yeni sürüm açılır. Kayıtlar IndexedDB'de durduğu için güncelleme onlara dokunmaz.

## Eski tarayıcı sürümünden kayıtları taşıma

Eski sürümün verileri başka bir adreste durduğu için kendiliğinden gelmez:

1. Eski sürümden kayıtlarını JSON olarak dışa aktar.
2. Bu uygulamada **Ayarlar → Yedekten geri yükle**'ye dokun, dosyayı seç ya da metni yapıştır.
3. **Birleştir**'e dokun.

## Bilgi kaynakları

Destek sayfasındaki bilgiler `data/saglik.json` ve `data/destek.json`, Rehber'deki bilgiler `data/sigaralar.json`,
`data/zararli.json` ve `data/cakmaklar.json` dosyalarındadır. Her maddede kaynağın
özgün cümlesi (`alinti`), kaynak bağlantısı, yayın ve erişim tarihi bulunur; dosyalarda `guncelleme` tarihi vardır.
Kaynağı bulunamayan bilgi "Doğrulanamadı" olarak gösterilir; başka ülkedeki bir değer Türkiye'deki
çeşidin değeriymiş gibi yazılmaz. Hiçbir kayıtta dolu olmayan alanlar ise yer kaplamasın diye satır olarak
gösterilmez, tek bir notta anılır: Destek'te 8 saat ve 48 saat, Rehber'de sigara çeşitlerinin renk, uzunluk,
filtre, kapsül, harman, fiyat, katran, nikotin ve karbon monoksit değerleri ile kaynağı bulunamayan marka sahibi
ve menşe. `tests/unit/veri.test.js`, metinlerdeki her sayının kaynak alıntısında
geçtiğini (ya da hesabının yazılı olduğunu) denetler. Rehber kaynaklarının tam listesi uygulamada, her sayfanın
sonundaki "Kaynaklar" bölümündedir.

Destek sayfasının kaynakları:

| Kaynak | Yayın | Erişim |
|---|---|---|
| [WHO: Tobacco: Health benefits of smoking cessation](https://www.who.int/news-room/questions-and-answers/item/tobacco-health-benefits-of-smoking-cessation) | 25.02.2020 | 07.12.2026 |
| [Sağlık Bakanlığı: Hayatınız Duman Altında Kalmasın](https://www.saglik.gov.tr/TR-102259/hayatiniz-duman-altinda-kalmasin.html) | 09.02.2024 | 07.12.2026 |
| [ALO 171: Nasıl destek alabilirim?](https://alo171.saglik.gov.tr/TR-66752/nasil-destek-alabilirim-.html) | 21.06.2023 | 07.12.2026 |
| [NCI: Tips for Coping with Nicotine Withdrawal and Triggers](https://www.cancer.gov/about-cancer/causes-prevention/risk/tobacco/withdrawal-fact-sheet) | 03.01.2022 | 07.12.2026 |
| [NHS: Managing nicotine withdrawal symptoms](https://www.nhs.uk/better-health/quit-smoking/staying-smoke-free/managing-nicotine-withdrawal-symptoms/) | tarih yok | 07.12.2026 |

CDC sayfası erişim sırasında otomatik isteklere kapalıydı (HTTP 403), bu yüzden kaynak olarak kullanılmadı.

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
js/core/                 saf hesaplar (limit ve tarih, plan, para, istatistik, yedek, CSV, arama); birim testleri bunları çağırır
js/core/anahtarlar.js    localStorage anahtarlarının tek listesi (index.html'deki ilk boyama betiği de aynılarını kullanır)
js/ui/                   sayfalar; ui/gecmis.js "Kayıtları düzelt" penceresi
data/                    Destek ve Rehber sayfalarının kaynaklı bilgileri (JSON)
fonts/                   Sofia Sans Extra Condensed ve Instrument Sans (SIL OFL 1.1)
icons/                   192 ve 512 px ikonlar (normal ve maskable), iPhone ikonu, kısayol ikonları
tests/unit/              birim testleri (node --test, ek paket gerekmez)
tests/e2e/               Playwright ile telefon görünümünde uçtan uca denetim
tests/fixtures/          sahte veriyle her yedek şemasından bir örnek
tools/ikonlar.cjs        ikonları üretir (ardından tools/png_kucult.py ile küçültülür)
```

Komutlar:

```bash
npm test            # birim testleri
npm run test:e2e    # uçtan uca denetim (Playwright ve Chromium gerekir)
```

GitHub Actions her değişiklikte ikisini de çalıştırır; uçtan uca testin ekran görüntüleri çalışmanın
"e2e-ekran-goruntuleri" çıktısından indirilebilir. Yayın ancak ikisi de geçerse yapılır.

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
