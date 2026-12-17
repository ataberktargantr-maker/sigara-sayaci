// Rehber: Türkiye'deki sigaralar, dumandaki zararlı maddeler ve çakmaklar. Bilgiler data/sigaralar.json,
// data/zararli.json ve data/cakmaklar.json'dan gelir; her kaydın altında kaynağı yazar. Kaynağı olmayan bilgi
// "Doğrulanamadı" olarak gösterilir. Tarafsız bilgi sayfasıdır: sıralama, öneri, satın alma bağlantısı,
// logo ya da paket fotoğrafı yoktur.

import { veriYukle } from "../veri.js";
import { $, esc } from "./ortak.js";
import { atif, alintilar, kaynakSatiri, kaynakListesi } from "./kaynak.js";

const ALTLAR = {
  sigaralar: { ad: "Sigaralar", baslik: "Sigaralar (Türkiye)", ozet: "Türkiye'de satış belgesi olan sigaralar: şirket, marka ve çeşit. Yasal sınırlar ve pakette yazanlar." },
  zararli: { ad: "Zararlı maddeler", baslik: "Zararlı maddeler", ozet: "Dumandaki zararlı maddeler, vücuttaki etkileri ve IARC kanser grupları. Nikotin, pasif içicilik." },
  cakmaklar: { ad: "Çakmaklar", baslik: "Çakmaklar", ozet: "Çakmak türleri, markalar, Türkiye pazarı ve güvenlik: çocuk kilidi, uçakta taşıma, gaz doldurma." }
};

const DG = '<b class="dg">Doğrulanamadı</b>';

const veri = {};          // sayfa adı → JSON
const hata = {};
let cizilen = null;       // #rehber-icerik içinde şu an çizili olan alt sayfa ("" = Rehber ana sayfası)
let istenen = null;
const secim = { sigaralar: { q: "", sirket: "" }, zararli: { q: "", grup: "" }, cakmaklar: { q: "", bolum: "" } };

// ---------- arama ----------

/** Aramada büyük/küçük harf ve Türkçe harf farkı gözetilmez: "İçim", "icim", "ICIM" aynıdır. */
export function aramaMetni(s) {
  return String(s).toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i");
}
const kelimeler = (q) => aramaMetni(q).split(/\s+/).filter(Boolean);
const uyar = (metin, k) => k.every((x) => metin.includes(x));

/** Marka formundaki "Listeden seç" için düz liste: marka + çeşit, şirket. Sıra resmî listedeki gibidir. */
export function cesitListesi(d) {
  const out = [];
  for (const s of d.sirketler) {
    for (const m of s.markalar) {
      for (const c of m.cesitler) {
        const ad = m.ad + " " + c.ibare;
        out.push({ ad, sirket: s.sayfa, ara: aramaMetni(ad + " " + s.sayfa + " " + c.diger) });
      }
    }
  }
  return out;
}

// ---------- ortak parçalar ----------

/** Bir alanın değeri: kaynaklı metin + atıf; kaynak yoksa "Doğrulanamadı". */
function deger(m, k) {
  if (!m) return DG;
  if (m.dogrulanamadi || !m.kaynak.length) {
    const kalan = m.metin.replace(/^Doğrulanamadı[:.]?\s*/, "");
    return '<b class="dg">Doğrulanamadı' + (kalan ? ":" : "") + "</b>" + (kalan ? " " + esc(kalan) : "");
  }
  return esc(m.metin) + atif(m, k);
}

const alan = (ad, html) => "<div><dt>" + esc(ad) + "</dt><dd>" + html + "</dd></div>";
const dolu = (liste) => liste.filter(Boolean);
const kaynakAlti = (maddeler, k) => kaynakSatiri(dolu(maddeler), k) + alintilar(dolu(maddeler), k);

function sekmelerHTML(aktif) {
  return '<nav class="rh-sekmeler" aria-label="Rehber bölümleri">' + Object.keys(ALTLAR).map((a) =>
    '<a href="#/rehber/' + a + '"' + (a === aktif ? ' aria-current="page"' : "") + ">" + esc(ALTLAR[a].ad) + "</a>").join("") + "</nav>";
}

function aramaHTML(ad, yer, secHTML, secEtiket) {
  return '<div class="rh-ara" role="search">' +
    '<div><label class="fl" for="rh-q">Ara</label>' +
    '<input type="search" id="rh-q" class="input" autocomplete="off" enterkeyhint="search" placeholder="' + esc(yer) + '"></div>' +
    '<div><label class="fl" for="rh-filtre">' + esc(secEtiket) + "</label>" +
    '<select id="rh-filtre" class="rh-sec">' + secHTML + "</select></div>" +
    "</div>" +
    '<p class="rh-sayi" id="rh-sayi" aria-live="polite"></p>' +
    '<p class="not rh-yok" id="rh-yok" hidden>Sonuç yok. Başka bir kelime dene ya da filtreyi "' + esc(ad) + '" yap.</p>';
}

const secenek = (v, ad) => '<option value="' + esc(v) + '">' + esc(ad) + "</option>";

// ---------- Rehber ana sayfası ----------

function anaHTML() {
  return '<p class="hint">Tarafsız bilgi sayfaları. Sıralama, öneri ya da reklam değildir; her bilginin altında kaynağı yazar. ' +
    'Kaynağı bulunamayan bilgi "Doğrulanamadı" olarak gösterilir.</p>' +
    '<nav class="rh-ana" aria-label="Rehber bölümleri">' + Object.keys(ALTLAR).map((a) =>
      '<a class="rh-kart" href="#/rehber/' + a + '"><b>' + esc(ALTLAR[a].ad) + "</b><span>" + esc(ALTLAR[a].ozet) + "</span></a>").join("") +
    "</nav>" +
    '<p class="hint">Bilgiler internetsiz de açılır; kaynak bağlantıları internet ister.</p>';
}

// ---------- Sigaralar ----------

const SIGARA_ALANLARI = {
  renk: "Renk kodu", uzunluk: "Uzunluk / kalınlık", filtre: "Filtre tipi", kapsul: "Kapsül", harman: "Tütün harmanı",
  fiyat: "Güncel fiyat", katran: "Katran (mg)", nikotin: "Nikotin (mg)", co: "Karbon monoksit (mg)"
};

function girisHTML(d) {
  const k = d.kaynaklar;
  return '<section class="card" aria-labelledby="h-rh-giris">' +
    '<div class="card-head"><h3 id="h-rh-giris">Bilmen gerekenler</h3></div>' +
    d.giris.map((g, i) =>
      '<details class="rh-bolum"' + (i === 0 ? " open" : "") + "><summary>" + esc(g.baslik) + "</summary>" +
        '<ul class="rh-maddeler">' + g.maddeler.map((m) => "<li>" + deger(m, k) + "</li>").join("") + "</ul>" +
        kaynakAlti(g.maddeler, k) +
      "</details>").join("") +
    "</section>";
}

function sigaralarHTML(d) {
  const k = d.kaynaklar;
  const sirketSec = secenek("", "Tüm şirketler") + d.sirketler.map((s, i) => secenek(String(i), s.ad)).join("");
  const sirketler = d.sirketler.map((s, si) =>
    '<section class="card rh-sirket" data-sirket="' + si + '" aria-labelledby="h-rh-s' + si + '">' +
      '<div class="card-head"><h3 id="h-rh-s' + si + '">' + esc(s.ad) + "</h3></div>" +
      (s.not ? '<p class="rh-not">' + deger(s.not, k) + "</p>" + kaynakAlti([s.not], k) : "") +
      s.markalar.map((m, mi) =>
        '<div class="rh-marka">' +
          "<h4>" + esc(m.ad) + "</h4>" +
          '<dl class="rh-alanlar">' + alan("Marka sahibi", deger(m.sahip, k)) + alan("Menşe", deger(m.mense, k)) + "</dl>" +
          kaynakAlti([m.sahip, m.mense], k) +
          '<ul class="rh-cesitler">' + m.cesitler.map((c, ci) =>
            '<li data-ara="' + esc(aramaMetni(s.ad + " " + s.sayfa + " " + m.ad + " " + c.ibare + " " + c.diger)) + '">' +
              '<details class="rh-cesit" data-yer="' + si + "." + mi + "." + ci + '">' +
                "<summary><span>" + esc(m.ad + " " + c.ibare) + "</span><small>" + esc(c.diger) + "</small></summary>" +
                '<div class="rh-ic"></div>' +
              "</details></li>").join("") +
          "</ul>" +
        "</div>").join("") +
    "</section>").join("");
  const yok = d.listedeYok.map((x) => "<li><b>" + esc(x.marka) + ":</b> " + deger(x.bilgi, k) + kaynakAlti([x.bilgi], k) + "</li>").join("");
  return '<h2 class="rh-baslik">' + esc(ALTLAR.sigaralar.baslik) + "</h2>" +
    '<p class="hint">' + esc(d.aciklama) + "</p>" +
    girisHTML(d) +
    '<section class="card" aria-labelledby="h-rh-liste">' +
      '<div class="card-head"><h3 id="h-rh-liste">Şirket, marka ve çeşit</h3></div>' +
      '<p class="hint">Resmî listede ' + deger(d.listeKaynak, k) + " Sıra listedeki gibidir (şirket adına göre); öneri değildir. " +
        "Bir çeşide dokununca bilgileri açılır. Parantez içi: " + esc(d.ortak.diger.aciklama) + "</p>" +
      aramaHTML("Tüm şirketler", "Marka ya da çeşit, ör. Marlboro", sirketSec, "Şirket") +
    "</section>" +
    sirketler +
    (yok ? '<section class="card rh-sirket-yok" aria-labelledby="h-rh-yok"><div class="card-head"><h3 id="h-rh-yok">Listede olmayan</h3></div>' +
      '<ul class="rh-maddeler">' + yok + "</ul></section>" : "") +
    kaynakListesi([d], "h-rh-kaynaklar");
}

/** Çeşit kutusu açılınca içi doldurulur (255 çeşidin hepsini baştan çizmemek için). */
function cesitIcHTML(d, yer) {
  const [si, mi, ci] = yer.split(".").map(Number);
  const s = d.sirketler[si], m = s.markalar[mi], c = m.cesitler[ci], k = d.kaynaklar, o = d.ortak;
  const dg = (id) => (o.dogrulanamadi.indexOf(id) >= 0 ? DG : null);
  const satirlar = [
    alan("Şirket (resmî listede)", esc(s.ad) + atif(d.listeKaynak, k)),
    alan("Marka sahibi", deger(m.sahip, k)),
    alan("Menşe", deger(m.mense, k)),
    alan(SIGARA_ALANLARI.renk, dg("renk")),
    alan(SIGARA_ALANLARI.uzunluk, dg("uzunluk") + (c.diger ? '<br><span class="rh-kucuk">Listede yazan: ' + esc(c.diger) + "</span>" : "")),
    alan(SIGARA_ALANLARI.filtre, dg("filtre")),
    alan(SIGARA_ALANLARI.kapsul, dg("kapsul")),
    alan("Paketteki adet", deger(o.adet, k)),
    alan(SIGARA_ALANLARI.harman, dg("harman")),
    alan(SIGARA_ALANLARI.fiyat, dg("fiyat")),
    alan(SIGARA_ALANLARI.katran, dg("katran")),
    alan(SIGARA_ALANLARI.nikotin, dg("nikotin")),
    alan(SIGARA_ALANLARI.co, dg("co"))
  ];
  return '<dl class="rh-alanlar">' + satirlar.join("") + "</dl>" +
    '<p class="hint">Katran, nikotin ve karbon monoksit için bu çeşide ait doğrulanabilir bir kaynak bulunamadı. ' +
      "Başka ülkelerdeki değerler buraya yazılmaz. Yasal üst sınırlar yukarıda, \"Bilmen gerekenler\" bölümünde.</p>" +
    kaynakAlti([d.listeKaynak, o.adet, m.sahip, m.mense], k);
}

function sigaraFiltre(kutu) {
  const st = secim.sigaralar, kel = kelimeler(st.q);
  let n = 0;
  kutu.querySelectorAll(".rh-sirket").forEach((sec) => {
    const sOk = !st.sirket || sec.dataset.sirket === st.sirket;
    let sGor = 0;
    sec.querySelectorAll(".rh-marka").forEach((m) => {
      let mGor = 0;
      m.querySelectorAll("li[data-ara]").forEach((li) => {
        const ok = sOk && uyar(li.dataset.ara, kel);
        li.hidden = !ok;
        if (ok) mGor++;
      });
      m.hidden = !mGor;
      sGor += mGor;
    });
    sec.hidden = !sGor;
    n += sGor;
  });
  return [n, " çeşit"];
}

// ---------- Zararlı maddeler ----------

function grupAdi(g) { return g ? "IARC Grup " + g : "IARC: ayrı kayıt yok"; }

function zararliHTML(d) {
  const k = d.kaynaklar;
  const gruplar = [];
  d.maddeler.forEach((m) => { const g = m.iarc.grup || "yok"; if (gruplar.indexOf(g) < 0) gruplar.push(g); });
  const sira = ["1", "2A", "2B", "3", "yok"].filter((g) => gruplar.indexOf(g) >= 0);
  const sec = secenek("", "Tüm maddeler") + sira.map((g) => secenek(g, g === "yok" ? "IARC listesinde ayrı kaydı yok" : "IARC Grup " + g)).join("");
  const maddeler = d.maddeler.map((m) => {
    const tum = [m.ne, m.dumanda].concat(m.etki, [m.iarc]);
    const ara = aramaMetni([m.ad, m.en].concat(dolu(tum).map((x) => x.metin)).join(" "));
    return '<details class="rh-ac rh-madde" data-grup="' + esc(m.iarc.grup || "yok") + '" data-ara="' + esc(ara) + '">' +
      '<summary><span class="rh-ad">' + esc(m.ad) + (m.en && m.en !== m.ad ? ' <small lang="en">' + esc(m.en) + "</small>" : "") + "</span>" +
        '<span class="rozet' + (m.iarc.grup === "1" ? " g1" : "") + '">' + esc(grupAdi(m.iarc.grup)) + "</span></summary>" +
      '<dl class="rh-alanlar">' +
        alan("Nedir?", deger(m.ne, k)) +
        alan("Dumanda nereden gelir?", deger(m.dumanda, k)) +
        alan("Vücuttaki etkisi", m.etki.length ? m.etki.map((e) => deger(e, k)).join("<br>") : DG) +
        alan("IARC grubu", deger(m.iarc, k)) +
      "</dl>" +
      kaynakAlti(tum, k) +
    "</details>";
  }).join("");
  const gruplarHTML = Object.keys(d.iarcGruplar).map((g) => "<li>" + deger(d.iarcGruplar[g], k) + "</li>").join("");
  const konular = d.konular.map((t, i) => {
    const tum = t.maddeler.slice();
    let tablo = "";
    if (t.tablo) {
      tablo = '<div class="rh-kars">' + t.tablo.map((r) => {
        tum.push(r.nasil, r.icerik);
        return "<div><h4>" + esc(r.ad) + '</h4><dl class="rh-alanlar">' + alan("Nasıl çalışır?", deger(r.nasil, k)) + alan("Ne çıkar?", deger(r.icerik, k)) + "</dl></div>";
      }).join("") + "</div>";
    }
    return '<section class="card rh-konu" aria-labelledby="h-rh-k' + i + '">' +
      '<div class="card-head"><h3 id="h-rh-k' + i + '">' + esc(t.baslik) + "</h3></div>" +
      tablo +
      '<ul class="rh-maddeler">' + t.maddeler.map((m) => "<li>" + deger(m, k) + "</li>").join("") + "</ul>" +
      kaynakAlti(tum, k) +
    "</section>";
  }).join("");
  return '<h2 class="rh-baslik">' + esc(ALTLAR.zararli.baslik) + "</h2>" +
    '<p class="hint">' + esc(d.aciklama) + "</p>" +
    '<section class="card" aria-labelledby="h-rh-liste">' +
      '<div class="card-head"><h3 id="h-rh-liste">Maddeler</h3></div>' +
      '<p class="hint">Bir maddeye dokununca ne olduğu, dumanda nereden geldiği, vücuttaki etkisi ve IARC grubu açılır.</p>' +
      aramaHTML("Tüm maddeler", "Madde adı, ör. benzen", sec, "IARC grubu") +
    "</section>" +
    '<div class="rh-liste">' + maddeler + "</div>" +
    '<section class="card" aria-labelledby="h-rh-gruplar"><div class="card-head"><h3 id="h-rh-gruplar">IARC grupları ne demek?</h3></div>' +
      '<ul class="rh-maddeler">' + gruplarHTML + "</ul>" + kaynakAlti(Object.values(d.iarcGruplar), k) + "</section>" +
    konular +
    kaynakListesi([d], "h-rh-kaynaklar");
}

function zararliFiltre(kutu) {
  const st = secim.zararli, kel = kelimeler(st.q);
  let n = 0;
  kutu.querySelectorAll(".rh-madde").forEach((el) => {
    const ok = (!st.grup || el.dataset.grup === st.grup) && uyar(el.dataset.ara, kel);
    el.hidden = !ok;
    if (ok) n++;
  });
  return [n, " madde"];
}

// ---------- Çakmaklar ----------

function cakmaklarHTML(d) {
  const k = d.kaynaklar;
  const sec = secenek("", "Tüm bölümler") + secenek("turler", "Türler") + secenek("markalar", "Markalar") + secenek("pazar", "Türkiye pazarı") + secenek("guvenlik", "Güvenlik");
  const kayit = (ad, nesne, alanlar) => {
    const tum = alanlar.map((a) => nesne[a.id]);
    const ara = aramaMetni([ad].concat(dolu(tum).map((x) => x.metin)).join(" "));
    return '<details class="rh-ac rh-kayit" data-ara="' + esc(ara) + '"><summary><span class="rh-ad">' + esc(ad) + "</span></summary>" +
      '<dl class="rh-alanlar">' + alanlar.map((a) => alan(a.ad, deger(nesne[a.id], k))).join("") + "</dl>" +
      kaynakAlti(tum, k) + "</details>";
  };
  const turler = d.turler.map((t) => kayit(t.ad, t, d.turAlanlari)).join("");
  const markalar = d.markalar.map((m) => kayit(m.ad, m, d.markaAlanlari)).join("");
  // Madde listesi olan bölümler (Türkiye pazarı, güvenlik): her başlık bir kart.
  const kartlar = (liste, onek) => (liste || []).map((g, i) =>
    '<section class="card rh-kayit" data-ara="' + esc(aramaMetni(g.baslik + " " + g.maddeler.map((m) => m.metin).join(" "))) + '" aria-labelledby="h-rh-' + onek + i + '">' +
      '<div class="card-head"><h4 id="h-rh-' + onek + i + '">' + esc(g.baslik) + "</h4></div>" +
      '<ul class="rh-maddeler">' + g.maddeler.map((m) => "<li>" + deger(m, k) + "</li>").join("") + "</ul>" +
      kaynakAlti(g.maddeler, k) +
    "</section>").join("");
  const bolum = (id, baslik, not, ic) => '<div class="rh-bolumler" data-bolum="' + id + '">' +
    '<h3 class="rh-ara-baslik" id="h-rh-' + id + '">' + esc(baslik) + "</h3>" + (not ? '<p class="hint">' + not + "</p>" : "") + ic + "</div>";
  return '<h2 class="rh-baslik">' + esc(ALTLAR.cakmaklar.baslik) + "</h2>" +
    '<p class="hint">' + esc(d.aciklama) + "</p>" +
    '<section class="card" aria-labelledby="h-rh-liste">' +
      '<div class="card-head"><h3 id="h-rh-liste">Ara</h3></div>' +
      aramaHTML("Tüm bölümler", "Tür, marka ya da konu, ör. Zippo", sec, "Bölüm") +
    "</section>" +
    bolum("turler", "Çakmak türleri", "Bir türe dokununca çalışma prensibi, yakıtı, rüzgâr dayanımı, dolumu, bakımı, artı ve eksileri açılır.", turler) +
    bolum("markalar", "Markalar", "Fiyatlar için doğrulanabilir bir kaynak bulunamadı; bu yüzden fiyat yazılmaz.", markalar) +
    bolum("pazar", "Türkiye pazarı", "Gazete yazısı eski; bugünkü durumu göstermeyebilir. Dış ticaret verisi dolar cinsindendir, adet göstermez. Pazar payları marka sıralaması olacağı için yazılmadı.", kartlar(d.pazar, "p")) +
    bolum("guvenlik", "Güvenlik", "", kartlar(d.guvenlik, "g")) +
    kaynakListesi([d], "h-rh-kaynaklar");
}

function cakmakFiltre(kutu) {
  const st = secim.cakmaklar, kel = kelimeler(st.q);
  let n = 0;
  kutu.querySelectorAll(".rh-bolumler").forEach((b) => {
    const bOk = !st.bolum || b.dataset.bolum === st.bolum;
    let bGor = 0;
    b.querySelectorAll(".rh-kayit").forEach((el) => {
      const ok = bOk && uyar(el.dataset.ara, kel);
      el.hidden = !ok;
      if (ok) bGor++;
    });
    b.hidden = !bGor;
    n += bGor;
  });
  return [n, " kayıt"];
}

// ---------- çizim ----------

const CIZ = { sigaralar: sigaralarHTML, zararli: zararliHTML, cakmaklar: cakmaklarHTML };
const FILTRE = { sigaralar: sigaraFiltre, zararli: zararliFiltre, cakmaklar: cakmakFiltre };
const SEC_ANAHTAR = { sigaralar: "sirket", zararli: "grup", cakmaklar: "bolum" };

function filtreUygula(alt) {
  const kutu = $("#rehber-icerik");
  const [n, birim] = FILTRE[alt](kutu);
  $("#rh-sayi").textContent = n ? n + birim + " gösteriliyor" : "";
  $("#rh-yok").hidden = n > 0;
}

/** Rehber sayfasını çizer. alt: "sigaralar", "zararli", "cakmaklar" ya da boş (ana sayfa). Aynı sayfa yeniden çizilmez. */
export function rehberCiz(alt) {
  const kutu = $("#rehber-icerik");
  if (!kutu) return;
  const a = ALTLAR[alt] ? alt : "";
  istenen = a;
  if (cizilen === a) return;
  if (!a) { kutu.innerHTML = anaHTML(); cizilen = a; return; }
  const d = veri[a];
  if (!d) {
    cizilen = null;
    kutu.innerHTML = sekmelerHTML(a) + (hata[a]
      ? '<div class="not"><p>Bilgiler yüklenemedi. İnternete bağlanıp sayfayı yenilemeyi dene.</p></div>'
      : '<p class="hint">Yükleniyor…</p>');
    if (!hata[a]) yukle(a);
    return;
  }
  kutu.innerHTML = sekmelerHTML(a) + CIZ[a](d);
  cizilen = a;
  $("#rh-q").value = secim[a].q;
  $("#rh-filtre").value = secim[a][SEC_ANAHTAR[a]];
  filtreUygula(a);
}

function yukle(a) {
  veriYukle(a).then((d) => { veri[a] = d; hata[a] = false; if (istenen === a) rehberCiz(a); },
    () => { hata[a] = true; if (istenen === a) { cizilen = "-"; rehberCiz(a); } });
}

/** Alt sayfanın başlığı (sekme adı için). */
export function rehberBaslik(alt) { return ALTLAR[alt] ? ALTLAR[alt].ad : null; }

export function rehberKur() {
  const kutu = $("#rehber-icerik");
  kutu.addEventListener("input", (ev) => {
    if (ev.target.id !== "rh-q" || !ALTLAR[cizilen]) return;
    secim[cizilen].q = ev.target.value;
    filtreUygula(cizilen);
  });
  kutu.addEventListener("change", (ev) => {
    if (ev.target.id !== "rh-filtre" || !ALTLAR[cizilen]) return;
    secim[cizilen][SEC_ANAHTAR[cizilen]] = ev.target.value;
    filtreUygula(cizilen);
  });
  // "toggle" olayı kabarmaz; yakalama aşamasında dinlenir.
  kutu.addEventListener("toggle", (ev) => {
    const el = ev.target;
    if (!el.open || !el.classList || !el.classList.contains("rh-cesit")) return;
    const ic = el.querySelector(".rh-ic");
    if (ic && !ic.childElementCount && veri.sigaralar) ic.innerHTML = cesitIcHTML(veri.sigaralar, el.dataset.yer);
  }, true);
}
