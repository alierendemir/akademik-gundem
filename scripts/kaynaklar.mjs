// Akademik Gündem kaynak listesi.
// Her kaynaktan yalnızca başlık, tarih, kısa özet (en çok 240 karakter) ve kaynağa bağlantı alınır. Tam metin kopyalanmaz.
// kategori: haber | kurum | ilan | firsat | sosyal | turkiye | dunya
// genel: true olan kaynaklarda akademik ilgi süzgeci uygulanmaz (Türkiye ve dünya gündemi).
const gn = (q) =>
  "https://news.google.com/rss/search?q=" + encodeURIComponent(q + " when:7d") + "&hl=tr&gl=TR&ceid=TR:tr";

// Genel gündemde magazin, spor ve üçüncü sayfa haberlerini ayıklar.
const MAGAZIN = /(?<![a-zçğıöşü])(survivor|magazin|ünlü (oyuncu|şarkıcı|isim)|dizisi|dizide|fragman|burç|transfer|galatasaray|fenerbahçe|beşiktaş|trabzonspor|maçı|maçta|maçın|derbi|gol |direksiyon|korkutan|dehşet|şok |olay yaratan|sosyal medyada gündem|kombin|sevgilisi|boşan|yangın|kaza|feci|dönme dolap|dalgalara|izleyenler|yürek ağız|tekne)/i;
const MAGAZIN_YAYIN = /^(son dakika|onedio|sporx|fotomaç|fanatik|ajansspor|magazin|habertürk magazin|posta|takvim|mynet|sabah spor|ntv spor|a spor|haberler\.com|internethaber|ensonhaber|gazete duvar spor|beyazperde)/i;

export const KAYNAKLAR = [
  // Resmî kurumlar (sayfa listesinden, kendi sitelerinden)
  { id: "yok-haber", ad: "YÖK", tur: "html", kategori: "kurum", url: "https://www.yok.gov.tr/tr/news", desen: /\/tr\/news\/[a-z0-9-]+-[A-Za-z0-9]{5}$/, detay: true },
  { id: "yok-duyuru", ad: "YÖK", tur: "html", kategori: "kurum", url: "https://www.yok.gov.tr/tr/announcements", desen: /\/tr\/announcements\/[a-z0-9-]+-[A-Za-z0-9]{5}$/, detay: true },
  { id: "uak-haber", ad: "ÜAK", tur: "html", kategori: "kurum", url: "https://www.uak.gov.tr/news", desen: /\/news\/[a-z0-9-]+-[A-Za-z0-9]{5}$/, detay: true },
  { id: "uak-duyuru", ad: "ÜAK", tur: "html", kategori: "kurum", url: "https://www.uak.gov.tr/announcements", desen: /\/announcements\/[a-z0-9-]+-[A-Za-z0-9]{5}$/, detay: true },
  { id: "tubitak-duyuru", ad: "TÜBİTAK", tur: "html", kategori: "kurum", url: "https://tubitak.gov.tr/tr/duyuru", desen: /\/tr\/duyuru\/[a-z0-9-]{8,}$/, detay: true },
  { id: "tubitak-haber", ad: "TÜBİTAK", tur: "html", kategori: "kurum", url: "https://tubitak.gov.tr/tr/haberler", desen: /\/tr\/haber\/[a-z0-9-]{8,}$/, detay: true },
  { id: "resmigazete", ad: "Resmî Gazete", tur: "resmigazete", kategori: "kurum" },

  // Basında yükseköğretim (Google Haberler araması: başlık, yayın ve bağlantı)
  { id: "gn-yok", ad: "Basın", tur: "rss", kategori: "haber", url: gn('YÖK OR "Yükseköğretim Kurulu" OR yükseköğretim') },
  { id: "gn-rektor", ad: "Basın", tur: "rss", kategori: "haber", url: gn('rektör atama OR "rektör atandı" OR "rektörlüğe atandı"') },
  { id: "gn-akademisyen", ad: "Basın", tur: "rss", kategori: "haber", url: gn('akademisyen OR akademisyenler OR "öğretim üyesi"') },
  { id: "gn-docentlik", ad: "Basın", tur: "rss", kategori: "haber", url: gn('doçentlik OR "Üniversitelerarası Kurul" OR profesörlük') },
  { id: "gn-tubitak", ad: "Basın", tur: "rss", kategori: "haber", url: gn('TÜBİTAK OR "Türkiye Bilimler Akademisi" OR TÜBA') },
  { id: "gn-ozgurluk", ad: "Basın", tur: "rss", kategori: "haber", url: gn('"akademik özgürlük" OR "üniversite özerkliği" OR "akademik liyakat"') },
  { id: "gn-maas", ad: "Basın", tur: "rss", kategori: "haber", url: gn('"akademisyen maaş" OR "akademik teşvik" OR "araştırma görevlisi"') },

  // Akademik ilanlar
  { id: "gn-ilan-ogretim-uyesi", ad: "Basın", tur: "rss", kategori: "ilan", url: gn('"öğretim üyesi alım ilanı" OR "öğretim üyesi alacak"') },
  { id: "gn-ilan-arastirma", ad: "Basın", tur: "rss", kategori: "ilan", url: gn('"araştırma görevlisi alım" OR "öğretim görevlisi alım" OR "akademik personel alım"') },

  // Fırsatlar: çağrı, burs, kongre
  { id: "gn-cagri", ad: "Basın", tur: "rss", kategori: "firsat", url: gn('TÜBİTAK çağrı OR "başvuruları başladı" burs akademik'), sart: /(çağrı|burs|başvuru|destek|hibe|ödül)/i, haric: /(kolej|bursluluk sınavı|lise|ilkokul|ortaokul|ne kadar oldu|kaç TL)/i },
  { id: "gn-ab", ad: "Basın", tur: "rss", kategori: "firsat", url: gn('"Ufuk Avrupa" OR "Horizon Europe" OR Erasmus+ çağrı'), sart: /(erasmus|ufuk avrupa|horizon|çağrı|hibe|proje)/i },
  { id: "gn-kongre", ad: "Basın", tur: "rss", kategori: "firsat", url: gn('"bildiri çağrısı" OR "uluslararası kongre" OR sempozyum akademik'), sart: /(kongre|sempozyum|konferans|bildiri|çalıştay)/i },

  // Türkiye ve dünya gündemi (yayıncıların kendi RSS akışları ve Google Haberler'in öne çıkan başlıkları)
  { id: "gn-turkiye", ad: "Basın", tur: "rss", kategori: "turkiye", genel: true, azami: 30, haric: MAGAZIN, haricYayin: MAGAZIN_YAYIN, url: "https://news.google.com/rss/headlines/section/geo/T%C3%BCrkiye?hl=tr&gl=TR&ceid=TR:tr" },
  { id: "aa-politika", ad: "Anadolu Ajansı", tur: "rss", kategori: "turkiye", genel: true, azami: 15, url: "https://www.aa.com.tr/tr/rss/default?cat=politika" },
  { id: "aa-guncel", ad: "Anadolu Ajansı", tur: "rss", kategori: "turkiye", genel: true, azami: 20, url: "https://www.aa.com.tr/tr/rss/default?cat=guncel" },
  { id: "gn-dunya", ad: "Basın", tur: "rss", kategori: "dunya", genel: true, azami: 30, haric: MAGAZIN, haricYayin: MAGAZIN_YAYIN, url: "https://news.google.com/rss/headlines/section/topic/WORLD?hl=tr&gl=TR&ceid=TR:tr" },
  { id: "bbc-turkce", ad: "BBC Türkçe", tur: "rss", kategori: "dunya", genel: true, azami: 20, url: "https://feeds.bbci.co.uk/turkce/rss.xml" },
  { id: "dw-turkce", ad: "DW Türkçe", tur: "rss", kategori: "dunya", genel: true, azami: 20, url: "https://rss.dw.com/rdf/rss-tur-all" },

  // Sosyal gündem: Bluesky açık arama (ücretsiz, anahtarsız)
  { id: "bsky-yok", ad: "Bluesky", tur: "bsky", kategori: "sosyal", sorgu: "YÖK" },
  { id: "bsky-akademisyen", ad: "Bluesky", tur: "bsky", kategori: "sosyal", sorgu: "akademisyen" },
  { id: "bsky-universite", ad: "Bluesky", tur: "bsky", kategori: "sosyal", sorgu: "üniversite rektör" },
  { id: "bsky-docentlik", ad: "Bluesky", tur: "bsky", kategori: "sosyal", sorgu: "doçentlik" },
];

// İçerik kategorisini başlıktan ince ayarlar (kurum duyuruları için).
export const KURALLAR = [
  { kategori: "ilan", re: /\b(alım ilanı|alımı ilanı|kadro ilanı|personel alım|öğretim üyesi alım|araştırma görevlisi alım|öğretim görevlisi alım)/i },
  { kategori: "firsat", re: /(çağrı|çağrısı|burs|başvuru(ları)? (başladı|açıldı|alınıyor)|destek programı|hibe|ödül|kongre|sempozyum|konferans|bildiri)/i },
];

// Akademiyle ilgisi zayıf başlıkları eler (Google Haberler geniş sonuç verebiliyor).
export const ILGI = /(üniversite|yükseköğretim|yök|akademi|akademisyen|öğretim (üyesi|görevlisi)|araştırma görevlisi|rektör|dekan|doçent|profesör|tübitak|tüba|üak|bilim|araştırma|lisansüstü|doktora|tez|burs|kongre|sempozyum|ilan|erasmus|ufuk avrupa|horizon|fakülte|kampüs|öğrenci)/i;

// Sosyal medya için daha dar ilgi süzgeci.
export const SOSYAL_ILGI = /(yök\b|yükseköğretim|akademisyen|akademide|akademik|üniversitelerde|üniversiteler|rektör|doçent|profesör|tübitak|araştırma görevlisi|öğretim üyesi|öğretim görevlisi|lisansüstü|doktora)/i;
