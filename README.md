# Akademik Gündem

Reklamsız akademik gündem uygulaması: YÖK, ÜAK, TÜBİTAK ve Resmî Gazete duyuruları, basında yükseköğretim haberleri, akademik kadro ilanları, burs, proje ve kongre çağrıları, sosyal medyada akademik gündem.

Adres: https://alierendemir.github.io/akademik-gundem/

## Nasıl çalışır

- `scripts/topla.mjs` her yarım saatte bir GitHub Actions'ta çalışır, `scripts/kaynaklar.mjs` içindeki kaynakları okur ve `data/haberler.json` dosyasını günceller. Bağımlılığı yoktur.
- Uygulama (`index.html`) bu dosyayı okur. Kaydedilenler ve kaynak tercihleri yalnızca cihazda saklanır.
- Her kaynaktan yalnızca başlık, tarih, kaynağın kendi kısa açıklaması (en çok 240 karakter) ve bağlantı alınır. Tam metin kopyalanmaz, içeriklerin hakları yayıncılarına aittir.
- Yeni bir kaynak eklemek için `scripts/kaynaklar.mjs` dosyasına bir satır eklemek yeter. HTML kaynaklarda hangi bağlantıların yakalandığını görmek için iş akışı "Bağlantıları yazdır" seçeneğiyle elle çalıştırılabilir.

## X (Twitter)

X gönderilerini okumak ücretli API ister (okunan gönderi başına ücret). Depo sırlarına `X_BEARER_TOKEN` eklenirse toplayıcı günde dört kez, her seferinde en çok 20 gönderi okur. Anahtar yoksa uygulama X aramalarını X uygulamasında açan bağlantılar ve Bluesky'daki akademik paylaşımları gösterir.

## Yayın

Depo ayarlarında Pages kaynağı "GitHub Actions" olmalıdır. İş akışı veriyi topladıktan sonra siteyi kendisi yayınlar.

Geliştiren: Ali Eren Demir
