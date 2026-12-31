// Akademik Gündem toplayıcı. GitHub Actions'ta zamanlanmış olarak çalışır, bağımlılığı yoktur (Node 20+).
// Çıktılar: data/haberler.json (uygulamanın okuduğu liste), data/arsiv.json (ilk görülme kayıtları), data/durum.json (kaynak durumu).
// Kullanım: node scripts/topla.mjs          (normal)
//           node scripts/topla.mjs --yokla  (HTML kaynaklarda bulunan bağlantıları yazdırır, hata ayıklama için)
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { createHash } from "node:crypto";
import { KAYNAKLAR, KURALLAR, ILGI, SOSYAL_ILGI } from "./kaynaklar.mjs";

const YOKLA = process.argv.includes("--yokla");
const SADECE = (process.argv.find((a) => a.startsWith("--kaynak=")) || "").slice(9) || process.env.SADECE_KAYNAK || "";
const KOK = new URL("..", import.meta.url).pathname;
const VERI = KOK + "data/";
const UA = "Mozilla/5.0 (compatible; AkademikGundem/1.0; +https://alierendemir.github.io/akademik-gundem/)";
const GUN = 86400000;
const SAKLA_GUN = 45; // arşivde tutulan süre
const AZAMI = 1200; // uygulamaya giden en çok öğe
const OZET = 240;

// ---------- yardımcılar ----------
const bekle = (ms) => new Promise((r) => setTimeout(r, ms));
async function getir(url, { zaman = 25000, tur = "text", basliklar = {} } = {}) {
  let son;
  for (let deneme = 0; deneme < 2; deneme++) {
    const ac = new AbortController();
    const t = setTimeout(() => ac.abort(), zaman);
    try {
      const r = await fetch(url, {
        signal: ac.signal,
        redirect: "follow",
        headers: { "user-agent": UA, "accept-language": "tr-TR,tr;q=0.9", accept: "*/*", ...basliklar },
      });
      if (!r.ok) throw new Error("HTTP " + r.status);
      if (tur === "json") return await r.json();
      const buf = new Uint8Array(await r.arrayBuffer());
      let cs = ((r.headers.get("content-type") || "").match(/charset=([\w-]+)/i) || [])[1];
      if (!cs) {
        const bas = new TextDecoder("latin1").decode(buf.slice(0, 3000));
        cs = (bas.match(/<meta[^>]+charset=["']?([\w-]+)/i) || bas.match(/encoding=["']([\w-]+)/i) || [])[1];
      }
      try {
        return new TextDecoder(cs || "utf-8").decode(buf);
      } catch {
        return new TextDecoder("utf-8").decode(buf);
      }
    } catch (e) {
      son = e;
      await bekle(1500);
    } finally {
      clearTimeout(t);
    }
  }
  throw son;
}

const VARLIK = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", hellip: "…", ndash: "–", mdash: "—", ccedil: "ç", Ccedil: "Ç", ouml: "ö", Ouml: "Ö", uuml: "ü", Uuml: "Ü", iacute: "í", acirc: "â", icirc: "î", ucirc: "û" };
function coz(s = "") {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => (n in VARLIK ? VARLIK[n] : m));
}
function duz(s = "") {
  return coz(coz(s).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<[^>]+>/g, " "))
    .replace(/\s+/g, " ")
    .trim();
}
function kisalt(s, n = OZET) {
  s = (s || "").trim();
  if (s.length <= n) return s;
  const k = s.slice(0, n);
  return k.slice(0, Math.max(k.lastIndexOf(" "), n - 30)).replace(/[\s,.;:–-]+$/, "") + "…";
}
const kucukTr = (t) => String(t || "").toLocaleLowerCase("tr");
const kimlik = (url) => createHash("sha1").update(url).digest("hex").slice(0, 12);
const etiket = (blok, ad) => {
  const m = blok.match(new RegExp("<" + ad + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + ad + ">", "i"));
  return m ? m[1] : "";
};
const nitelik = (etk, ad) => {
  const m = etk.match(new RegExp("\\s" + ad + "\\s*=\\s*(\"([^\"]*)\"|'([^']*)')", "i"));
  return m ? coz(m[2] ?? m[3] ?? "") : "";
};

// ---------- tarih ----------
const AYLAR = { oca: 0, şub: 1, sub: 1, mar: 2, nis: 3, may: 4, haz: 5, tem: 6, ağu: 7, agu: 7, eyl: 8, eki: 9, kas: 10, ara: 11 };
function tarihCoz(s) {
  if (!s) return null;
  s = String(s).trim();
  let m = s.match(/(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2}))?)?(Z|[+-]\d{2}:?\d{2})?/);
  if (m) {
    const iso = `${m[1]}-${m[2]}-${m[3]}T${m[4] || "12"}:${m[5] || "00"}:${m[6] || "00"}${m[7] ? (m[7] === "Z" ? "Z" : m[7].replace(/(\d{2})(\d{2})$/, "$1:$2")) : "+03:00"}`;
    const d = new Date(iso);
    if (!isNaN(d)) return d;
  }
  m = s.match(/\b(\d{1,2})[./](\d{1,2})[./](\d{4})\b/);
  if (m) return new Date(`${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}T12:00:00+03:00`);
  m = s.toLocaleLowerCase("tr").match(/\b(\d{1,2})\s+(oca|şub|sub|mar|nis|may|haz|tem|ağu|agu|eyl|eki|kas|ara)[a-zçğıöşü]*\.?\s+(\d{4})\b/);
  if (m) return new Date(`${m[3]}-${String(AYLAR[m[2]] + 1).padStart(2, "0")}-${m[1].padStart(2, "0")}T12:00:00+03:00`);
  const d = new Date(s);
  return isNaN(d) ? null : d;
}
function makulTarih(d, simdi) {
  if (!d || isNaN(d)) return null;
  if (d.getTime() > simdi + 2 * GUN) return null; // gelecekte olamaz
  if (d.getTime() < simdi - 3 * 365 * GUN) return null;
  return d;
}

// ---------- ayrıştırıcılar ----------
function rssAyristir(xml) {
  const ogeler = [];
  const bloklar = xml.match(/<item[\s>][\s\S]*?<\/item>/gi) || xml.match(/<entry[\s>][\s\S]*?<\/entry>/gi) || [];
  for (const b of bloklar) {
    let link = duz(etiket(b, "link"));
    if (!link) {
      const lm = b.match(/<link\b[^>]*>/i);
      if (lm) link = nitelik(lm[0], "href");
    }
    const kaynakEtk = b.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i);
    ogeler.push({
      baslik: duz(etiket(b, "title")),
      url: link.trim(),
      tarih: duz(etiket(b, "pubDate") || etiket(b, "published") || etiket(b, "updated") || etiket(b, "dc:date")),
      ozet: duz(etiket(b, "description") || etiket(b, "summary")),
      yayin: kaynakEtk ? duz(kaynakEtk[1]) : "",
    });
  }
  return ogeler;
}

function baglantilar(html, taban) {
  const sonuc = [];
  const re = /<a\b([^>]*)>([\s\S]*?)<\/a>/gi;
  let m;
  while ((m = re.exec(html))) {
    const href = nitelik(" " + m[1], "href");
    if (!href || href.startsWith("#") || href.startsWith("javascript")) continue;
    let tam;
    try {
      tam = new URL(href, taban).href;
    } catch {
      continue;
    }
    const metin = duz(m[2]);
    const baslikNit = nitelik(" " + m[1], "title");
    // bağlantının hemen ardından gelen kısa metin (tarih yakalamak için)
    const sonra = duz(html.slice(re.lastIndex, re.lastIndex + 600)).slice(0, 160);
    const once = duz(html.slice(Math.max(0, m.index - 600), m.index)).slice(-160);
    sonuc.push({ url: tam.replace(/#.*$/, ""), metin, baslikNit, sonra, once });
  }
  return sonuc;
}

function metaOku(html) {
  const meta = (ad) => {
    const re = new RegExp("<meta\\b[^>]*(?:property|name|itemprop)\\s*=\\s*[\"']" + ad + "[\"'][^>]*>", "i");
    const m = html.match(re);
    return m ? nitelik(m[0], "content") : "";
  };
  let tarih = meta("article:published_time") || meta("datePublished") || meta("date") || meta("DC.date") || "";
  if (!tarih) {
    const j = html.match(/"datePublished"\s*:\s*"([^"]+)"/);
    if (j) tarih = j[1];
  }
  if (!tarih) {
    const t = html.match(/<time\b[^>]*datetime\s*=\s*["']([^"']+)["']/i);
    if (t) tarih = t[1];
  }
  let govdeTarih = "";
  if (!tarih) {
    // sayfa gövdesinde ilk görülen gün.ay.yıl ya da "30 Aralık 2026"
    const g = duz(html.replace(/<(header|nav|footer)[\s\S]*?<\/\1>/gi, " "));
    const m = g.match(/\b\d{1,2}[./]\d{1,2}[./]20\d{2}\b/) || g.match(/\b\d{1,2}\s+(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık|Oca|Şub|Mar|Nis|May|Haz|Tem|Ağu|Eyl|Eki|Kas|Ara)\.?\s+20\d{2}\b/i);
    if (m) govdeTarih = m[0];
  }
  const ozet = meta("og:description") || meta("description") || meta("twitter:description");
  const baslik = meta("og:title") || duz(etiket(html, "title"));
  return { tarih: tarih || govdeTarih, ozet: duz(ozet), baslik };
}

// ---------- kaynak türleri ----------
async function rssKaynak(k) {
  const xml = await getir(k.url);
  return rssAyristir(xml).map((o) => {
    let baslik = o.baslik;
    let yayin = o.yayin;
    if (k.url.includes("news.google.com")) {
      // "Başlık - Yayın" biçimini ayır, Google özetini (bağlantı listesi) kullanma
      const i = baslik.lastIndexOf(" - ");
      if (i > 20) {
        if (!yayin) yayin = baslik.slice(i + 3);
        baslik = baslik.slice(0, i);
      }
      o.ozet = "";
    }
    return { baslik, url: o.url, tarih: o.tarih, ozet: o.ozet, yayin: yayin || k.ad };
  });
}

async function htmlKaynak(k, arsiv, simdi) {
  const html = await getir(k.url);
  const hepsi = baglantilar(html, k.url);
  if (YOKLA) {
    console.log(`\n--- ${k.id} (${hepsi.length} bağlantı)`);
    for (const b of hepsi.slice(0, 120)) console.log(" ", b.url, "|", (b.baslikNit || b.metin).slice(0, 80), "|", b.sonra.slice(0, 40));
  }
  const gorulen = new Map();
  for (const b of hepsi) {
    if (!k.desen.test(new URL(b.url).pathname)) continue;
    const baslik = (b.baslikNit || b.metin).replace(/\s*(Devamını Oku|Detay|Devamı)\s*$/i, "").trim();
    const onceki = gorulen.get(b.url);
    if (!onceki || baslik.length > onceki.baslik.length) gorulen.set(b.url, { url: b.url, baslik, ipucu: b.sonra + " " + b.once });
  }
  const sonuc = [];
  let detaySay = 0;
  let sira = -1;
  for (const o of gorulen.values()) {
    sira++;
    if (!o.baslik || o.baslik.length < 8) continue;
    const eski = arsiv[kimlik(o.url)];
    let tarih = "";
    let ozet = "";
    let baslik = o.baslik.replace(/\.{3}$|…$/, "").trim();
    if (eski) {
      if (eski.tarihKaynak) tarih = eski.tarih;
      ozet = eski.ozet;
      if (eski.baslik && eski.baslik.length > baslik.length) baslik = eski.baslik;
    }
    if (!tarih) {
      const ipucuTarih = tarihCoz((o.ipucu.match(/\b\d{1,2}[./]\d{1,2}[./]20\d{2}\b/) || o.ipucu.match(/\b\d{1,2}\s+(Ocak|Şubat|Mart|Nisan|Mayıs|Haziran|Temmuz|Ağustos|Eylül|Ekim|Kasım|Aralık|Oca|Şub|Mar|Nis|May|Haz|Tem|Ağu|Eyl|Eki|Kas|Ara)\.?\s+20\d{2}\b/i) || [""])[0]);
      if (ipucuTarih) tarih = ipucuTarih.toISOString();
    }
    let denendi = false;
    if ((!eski || !eski.dd) && k.detay && detaySay < 40 && (!tarih || !ozet)) {
      detaySay++;
      denendi = true;
      try {
        const d = metaOku(await getir(o.url, { zaman: 20000 }));
        if (!tarih) tarih = d.tarih;
        ozet = d.ozet;
        if (d.baslik && d.baslik.length > baslik.length && !/^(YÖK|TÜBİTAK|ÜAK)$/i.test(d.baslik)) baslik = d.baslik.replace(/\s*[|–-]\s*(T\.C\.|Yükseköğretim Kurulu|TÜBİTAK|Üniversitelerarası Kurul).*$/i, "");
      } catch (e) {
        /* detay okunamazsa başlıkla yetin */
      }
      await bekle(400);
    }
    // tarihi bulunamayan öğe: listenin en üstündeyse ve başlıkta geçmiş bir yıl yoksa yeni sayılır, değilse eski
    let eskiOlabilir = false;
    if (!tarih) {
      const yillar = (baslik.match(/\b20\d{2}\b/g) || []).map(Number);
      const buYil = new Date(simdi).getFullYear();
      eskiOlabilir = sira > 2 || (yillar.length > 0 && Math.max(...yillar) < buYil);
    }
    sonuc.push({ baslik, url: o.url, tarih, ozet, yayin: k.ad, dd: denendi || !!(eski && eski.dd), eskiOlabilir });
  }
  // sitenin genel açıklaması her sayfada aynıysa özet değildir
  const sayac = {};
  for (const o of sonuc) if (o.ozet) sayac[o.ozet] = (sayac[o.ozet] || 0) + 1;
  for (const o of sonuc) if (o.ozet && (sayac[o.ozet] >= 3 || /ilgili kuruluşudur\.?$/.test(o.ozet))) o.ozet = "";
  return sonuc;
}

// Resmî Gazete: günün fihristinden yükseköğretimle ilgili yönetmelik/kararlar ve ilan bölümünden üniversite ilanları
const RG = "https://www.resmigazete.gov.tr/";
const RG_ILGI = /(üniversite|yükseköğretim|yükseköğretim kurulu|teknoloji enstitüsü|rektör|öğretim üyesi|akademik|tübitak|türkiye bilimler akademisi|doçent)/i;
async function resmiGazete(k, arsiv, simdi) {
  const sonuc = [];
  const gunler = [0, 1, 2, 3].map((g) => new Date(simdi - g * GUN));
  const iki = (n) => String(n).padStart(2, "0");
  // tarihleri İstanbul saatine göre al
  const yerel = (d) => {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    return p.split("-");
  };
  const hatalar = [];
  for (const d of gunler) {
    const [y, a, g] = yerel(d);
    const kod = `${y}${a}${g}`;
    const tarih = `${y}-${a}-${g}T07:00:00+03:00`;
    const adresler = [
      { url: `${RG}eskiler/${y}/${a}/${kod}.htm`, tur: "fihrist" },
      { url: `${RG}ilanlar/eskiilanlar/${y}/${a}/${kod}-4.htm`, tur: "ilan" },
    ];
    for (const ad of adresler) {
      let html;
      try {
        html = await getir(ad.url, { zaman: 20000 });
      } catch (e) {
        hatalar.push(kod + " " + ad.tur + ": " + e.message);
        continue;
      }
      const bag = baglantilar(html, ad.url);
      if (YOKLA) {
        console.log(`\n--- resmigazete ${kod} ${ad.tur} (${bag.length})`);
        for (const b of bag.slice(0, 80)) console.log(" ", b.url, "|", b.metin.slice(0, 90), "|", b.once.slice(-60));
      }
      let ilanSay = 0;
      const kurumlar = [];
      for (const b of bag) {
        if (!/\.(pdf|htm)$/i.test(b.url) || !b.url.startsWith(RG)) continue;
        if (/eskiler\/\d{4}\/\d{2}\/\d{8}\.(htm|pdf)$|-4\.htm$/.test(b.url)) continue;
        const metin = b.metin.replace(/^[^0-9A-Za-zÇĞİÖŞÜçğıöşü]+/, "").trim();
        if (metin.length < 6) continue;
        if (ad.tur === "ilan") {
          if (!/(üniversite|teknoloji enstitüsü|yükseköğretim kurulu|bilimler akademisi)/i.test(kucukTr(metin))) continue;
          const kurum = metin.replace(/\s*(Rektörlüğünden|Başkanlığından)\s*:?\s*$/i, "").trim();
          const ek = /Rektörlüğünden/i.test(metin) ? " Rektörlüğü ilanı" : " ilanı";
          sonuc.push({ baslik: kurum + ek, url: b.url, tarih, ozet: `Resmî Gazete ${g}.${a}.${y}, Çeşitli İlanlar bölümü. İlan metni PDF olarak açılır.`, yayin: "Resmî Gazete", kategori: "ilan", grup: kod });
          ilanSay++;
          kurumlar.push(kurum);
        } else {
          if (!RG_ILGI.test(kucukTr(metin))) continue;
          sonuc.push({ baslik: metin, url: b.url, tarih, ozet: `Resmî Gazete ${g}.${a}.${y}`, yayin: "Resmî Gazete", kategori: "kurum" });
        }
      }
      if (ad.tur === "ilan" && ilanSay) {
        const ornek = kurumlar.slice(0, 4).join(", ");
        sonuc.push({ baslik: `Resmî Gazete'de ${g}.${a}.${y} günü ${ilanSay} yükseköğretim kurumunun ilanı var`, url: ad.url, tarih: `${y}-${a}-${g}T07:01:00+03:00`, ozet: kisalt(`Çeşitli İlanlar bölümünde ilanı olan kurumlardan bazıları: ${ornek}${kurumlar.length > 4 ? " ve diğerleri" : ""}. Tek tek görmek için İlanlar bölümüne bak.`), yayin: "Resmî Gazete", kategori: "ilan", ozetMi: true });
      }
      await bekle(500);
    }
  }
  if (!sonuc.length && hatalar.length >= 6) throw new Error(hatalar.slice(0, 3).join("; "));
  return sonuc;
}

// Bluesky açık arama: anahtar gerektirmez. Yalnızca Türkçe, yanıt olmayan ve en az birkaç etkileşim almış gönderiler.
async function bluesky(k) {
  const adresler = [
    "https://api.bsky.app/xrpc/app.bsky.feed.searchPosts",
    "https://public.api.bsky.app/xrpc/app.bsky.feed.searchPosts",
  ];
  let veri, son;
  for (const a of adresler) {
    try {
      veri = await getir(`${a}?q=${encodeURIComponent(k.sorgu)}&lang=tr&sort=top&limit=40`, { tur: "json", basliklar: { accept: "application/json" } });
      break;
    } catch (e) {
      son = e;
    }
  }
  if (!veri) throw son;
  const sonuc = [];
  for (const p of veri.posts || []) {
    const r = p.record || {};
    if (r.reply) continue;
    const etk = (p.likeCount || 0) + 2 * (p.repostCount || 0) + (p.replyCount || 0);
    if (etk < 8) continue;
    const metin = (r.text || "").replace(/\s+/g, " ").trim();
    if (metin.length < 40 || !SOSYAL_ILGI.test(kucukTr(metin))) continue;
    const rkey = (p.uri || "").split("/").pop();
    const url = `https://bsky.app/profile/${p.author.handle}/post/${rkey}`;
    sonuc.push({
      baslik: kisalt(metin, 200),
      url,
      tarih: r.createdAt || p.indexedAt,
      ozet: "",
      yayin: (p.author.displayName || p.author.handle).slice(0, 40) + " (Bluesky)",
      etkilesim: etk,
    });
  }
  return sonuc;
}

// X (Twitter) resmî API: yalnızca depo sırlarında X_BEARER_TOKEN varsa çalışır. Ücretlidir (okunan gönderi başına),
// bu yüzden her çalışmada en çok 2 sorgu x 10 gönderi okunur ve günde 4 kez çalışır.
async function xApi() {
  const anahtar = process.env.X_BEARER_TOKEN;
  if (!anahtar) return null;
  const saat = Number(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Istanbul", hour: "2-digit", hour12: false }).format(new Date()));
  const dakika = new Date().getUTCMinutes();
  if (![8, 12, 17, 21].includes(saat) || dakika >= 30) return null;
  const sorgular = ['(YÖK OR yükseköğretim OR rektör OR doçentlik) lang:tr -is:retweet -is:reply', "(akademisyen OR akademisyenler OR TÜBİTAK) lang:tr -is:retweet -is:reply"];
  const sonuc = [];
  for (const q of sorgular) {
    const url = `https://api.x.com/2/tweets/search/recent?max_results=10&sort_order=relevancy&query=${encodeURIComponent(q)}&tweet.fields=created_at,public_metrics,author_id&expansions=author_id&user.fields=username,name`;
    const v = await getir(url, { tur: "json", basliklar: { authorization: "Bearer " + anahtar } });
    const kisiler = Object.fromEntries((v.includes?.users || []).map((u) => [u.id, u]));
    for (const t of v.data || []) {
      const u = kisiler[t.author_id] || {};
      sonuc.push({ baslik: kisalt(t.text.replace(/\s+/g, " "), 200), url: `https://x.com/${u.username || "i"}/status/${t.id}`, tarih: t.created_at, ozet: "", yayin: (u.name || u.username || "X") + " (X)" });
    }
  }
  return sonuc;
}

// ---------- ana akış ----------
async function oku(dosya, varsayilan) {
  try {
    return JSON.parse(await readFile(VERI + dosya, "utf8"));
  } catch {
    return varsayilan;
  }
}

function kategoriBul(k, o) {
  if (o.kategori) return o.kategori;
  if (k.kategori === "kurum") for (const kural of KURALLAR) if (kural.re.test(kucukTr(o.baslik))) return kural.kategori;
  if (k.kategori === "haber" && KURALLAR[0].re.test(kucukTr(o.baslik))) return "ilan";
  return k.kategori;
}

const normal = (s) => s.toLocaleLowerCase("tr").replace(/[^a-zçğıöşü0-9 ]/g, "").replace(/\s+/g, " ").trim();

async function main() {
  await mkdir(VERI, { recursive: true });
  const simdi = Date.now();
  const arsiv = await oku("arsiv.json", {});
  const durumEski = await oku("durum.json", { kaynaklar: {} });
  const durum = { guncelleme: new Date(simdi).toISOString(), kaynaklar: {} };

  const isler = KAYNAKLAR.filter((k) => !SADECE || k.id === SADECE).map(async (k, sira) => {
    await bekle(sira * 250);
    const bas = Date.now();
    try {
      let ogeler;
      if (k.tur === "rss") ogeler = await rssKaynak(k);
      else if (k.tur === "html") ogeler = await htmlKaynak(k, arsiv, simdi);
      else if (k.tur === "resmigazete") ogeler = await resmiGazete(k, arsiv, simdi);
      else if (k.tur === "bsky") ogeler = await bluesky(k);
      else ogeler = [];
      return { k, ogeler, ms: Date.now() - bas };
    } catch (e) {
      return { k, hata: String(e.message || e).slice(0, 200), ms: Date.now() - bas };
    }
  });
  const sonuclar = await Promise.all(isler);
  try {
    const x = await xApi();
    if (x) sonuclar.push({ k: { id: "x-api", ad: "X", kategori: "sosyal" }, ogeler: x, ms: 0 });
  } catch (e) {
    sonuclar.push({ k: { id: "x-api", ad: "X", kategori: "sosyal" }, hata: String(e.message).slice(0, 200), ms: 0 });
  }

  let yeni = 0;
  for (const { k, ogeler, hata, ms } of sonuclar) {
    const eski = durumEski.kaynaklar?.[k.id] || {};
    if (hata) {
      durum.kaynaklar[k.id] = { ad: k.ad, durum: "hata", hata, sonBasari: eski.sonBasari || null, sayi: 0 };
      console.log(`✗ ${k.id}: ${hata}`);
      continue;
    }
    let sayi = 0;
    const sinirli = k.azami ? ogeler.slice(0, k.azami) : ogeler;
    for (const o of sinirli) {
      if (!o.url || !o.baslik || !/^https:\/\//.test(o.url)) continue;
      if (k.tur === "rss" && !k.genel && !ILGI.test(kucukTr(o.baslik))) continue;
      if (k.sart && !k.sart.test(kucukTr(o.baslik))) continue;
      if (k.haric && k.haric.test(kucukTr(o.baslik))) continue;
      if (k.haricYayin && k.haricYayin.test(o.yayin || "")) continue;
      const id = kimlik(o.url);
      const kayit = arsiv[id];
      const tarih = makulTarih(tarihCoz(o.tarih), simdi);
      if (kayit) {
        kayit.sonGorulme = simdi;
        if (!kayit.tarihKaynak && tarih) {
          kayit.tarih = tarih.toISOString();
          kayit.tarihKaynak = true;
        }
        if (o.etkilesim) kayit.etkilesim = o.etkilesim;
        if (!kayit.ozet && o.ozet) kayit.ozet = kisalt(o.ozet);
        if (o.dd) kayit.dd = true;
        if (k.kategori !== "sosyal") kayit.kategori = kategoriBul(k, o);
      } else {
        yeni++;
        arsiv[id] = {
          id,
          baslik: kisalt(o.baslik, 220),
          url: o.url,
          ozet: kisalt(o.ozet || ""),
          yayin: (o.yayin || k.ad).slice(0, 60),
          kaynak: k.id,
          kategori: kategoriBul(k, o),
          tarih: (tarih || new Date(o.eskiOlabilir || (k.tur === "html" && !durumEski.kaynaklar?.[k.id]?.sonBasari) ? simdi - 60 * GUN : simdi)).toISOString(),
          tarihKaynak: !!tarih,
          ilk: simdi,
          sonGorulme: simdi,
          ...(o.etkilesim ? { etkilesim: o.etkilesim } : {}),
          ...(o.dd ? { dd: true } : {}),
          ...(o.grup ? { grup: o.grup } : {}),
          ...(o.ozetMi ? { ozetMi: true } : {}),
        };
      }
      sayi++;
    }
    durum.kaynaklar[k.id] = { ad: k.ad, durum: "tamam", sayi, sonBasari: durum.guncelleme, ms };
    console.log(`✓ ${k.id}: ${sayi} öğe (${ms} ms)`);
  }
  // Önceki çalışmada olup bu çalışmada süzülen kaynakları da durum dosyasında tut
  for (const [id, d] of Object.entries(durumEski.kaynaklar || {})) if (!durum.kaynaklar[id] && SADECE) durum.kaynaklar[id] = d;

  // süzgeçlere artık uymayan eski kayıtları çıkar
    // kaynak listesinden çıkarılan kaynakların kayıtlarını da sil
  const kaynakHaritasi = Object.fromEntries(KAYNAKLAR.map((k) => [k.id, k]));
  for (const [id, o] of Object.entries(arsiv)) {
    const k = kaynakHaritasi[o.kaynak];
    if (!k) { delete arsiv[id]; continue; }
    if ((k.sart && !k.sart.test(kucukTr(o.baslik))) || (k.haric && k.haric.test(kucukTr(o.baslik))) || (k.haricYayin && k.haricYayin.test(o.yayin || "")) || (k.tur === "bsky" && !SOSYAL_ILGI.test(kucukTr(o.baslik)))) delete arsiv[id];
  }
  // eski kayıtları temizle
  for (const [id, o] of Object.entries(arsiv)) {
    const yas = simdi - Math.max(new Date(o.tarih).getTime(), o.kategori === "sosyal" ? 0 : o.ilk - 7 * GUN);
    const genelEski = (o.kategori === "turkiye" || o.kategori === "dunya") && simdi - Math.max(new Date(o.tarih).getTime(), o.sonGorulme || 0) > 4 * GUN;
    if (yas > SAKLA_GUN * GUN || genelEski || (o.kategori === "sosyal" && simdi - new Date(o.tarih).getTime() > 10 * GUN)) delete arsiv[id];
  }

  // aynı haberi farklı yayınlardan bir kez göster (başlık benzerliği)
  const liste = Object.values(arsiv).sort((a, b) => new Date(b.tarih) - new Date(a.tarih));
  const tekil = [];
  const gorulenBaslik = new Map();
  for (const o of liste) {
    const n = normal(o.baslik).slice(0, 70) + (o.grup ? "|" + o.grup : "");
    const ilk = gorulenBaslik.get(n);
    if (ilk) {
      ilk.diger = (ilk.diger || 0) + 1;
      continue;
    }
    const kopya = { id: o.id, b: o.baslik, u: o.url, o: o.ozet || undefined, y: o.yayin, k: o.kategori, t: o.tarih, s: o.kaynak };
    if (!o.tarihKaynak) kopya.tt = 1; // tarih ilk görülme anı
    if (o.etkilesim) kopya.e = o.etkilesim;
    if (o.grup) kopya.g = 1; // Akademi akışında gizlenir, İlanlar bölümünde görünür
    if (o.ozetMi) kopya.oz = 1;
    gorulenBaslik.set(n, kopya);
    tekil.push(kopya);
  }
  const cikti = { surum: 1, guncelleme: durum.guncelleme, sayi: Math.min(tekil.length, AZAMI), ogeler: tekil.slice(0, AZAMI) };

  // Her öğe tek satırda: depodaki değişiklikler küçük kalır
  const satirli = (nesne, anahtar) => {
    const { [anahtar]: dizi, ...bas } = nesne;
    return JSON.stringify(bas).slice(0, -1) + `,"${anahtar}":[\n` + dizi.map((x) => JSON.stringify(x)).join(",\n") + "\n]}\n";
  };
  if (!YOKLA) {
    await writeFile(VERI + "haberler.json", satirli(cikti, "ogeler"));
    const arsivDizi = Object.values(arsiv).sort((a, b) => b.ilk - a.ilk);
    await writeFile(VERI + "arsiv.json", "{\n" + arsivDizi.map((o) => JSON.stringify(o.id) + ":" + JSON.stringify(o)).join(",\n") + "\n}\n");
    await writeFile(VERI + "durum.json", JSON.stringify(durum, null, 1) + "\n");
  }
  console.log(`\nToplam ${cikti.sayi} öğe, bu çalışmada yeni ${yeni}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
