# Abonelik Takip

Aboneliklerinizi tek yerden yönetmenizi sağlayan, **web ve mobilde çalışan** responsive bir uygulama (PWA).
Kurulum, derleme veya sunucu tarafı gerekmez; veriler yalnızca cihazınızda (`localStorage`) saklanır.

## Özellikler

- **Özet:** aylık / yıllık toplam, bu ay kalan ödeme, aktif abonelik sayısı
- **Yaklaşan ödemeler** (30 gün) — ayarlanabilir gün eşiğinin altındakiler vurgulanır
- **Kategoriye göre** aylık harcama dağılımı
- **Abonelik listesi:** kart (ızgara) ve liste (tablo) görünümü arasında geçiş, arama, kategori/durum filtresi, sıralama
- **Takvim:** aylık görünümde ödeme günleri ve o ayın toplamı; ödemesi olan güne tıklayınca ödeme ayrıntıları (kart, e-posta, kaçıncı ödeme, bugüne kadar ödenen, sonraki ödemeler), boş güne tıklayınca o tarihle yeni abonelik
- Haftalık, aylık, 3 aylık, 6 aylık, yıllık periyotlar (ay sonu tarihleri doğru işlenir: 31 Ocak → 28 Şubat → 31 Mart)
- Çoklu para birimi (TRY, USD, EUR, GBP) — toplamlar para birimine göre ayrı gösterilir
- Aboneliği silmeden **durdurma** (toplamlara dahil edilmez)
- **Kayıtlı kartlar:** takma ad, son 4 hane, tür, banka, son kullanma tarihi. Her kartta kaç abonelik olduğu ve aylık
  yükü görünür; süresi dolan/yaklaşan kartlar ve süresi dolmuş karttan çekilecek ödemeler uyarılır.
  Güvenlik için **tam kart numarası ve CVV istenmez/saklanmaz** (yapıştırılırsa yalnızca son 4 hane alınır).
- Abonelik başına **hesap e-postası**
- **Deneme sürümü** işaretleme: deneme bitiş tarihi, Özet'te “Deneme sürümleri” listesi, listede filtre ve
  bitişe yaklaşınca bildirim (ilk ücretli ödeme tarihi otomatik olarak deneme bitişine ayarlanır)
- Açık / koyu tema, tarayıcı **bildirimleri** ile hatırlatma (uygulama açıldığında, günde bir kez)
- **JSON / CSV dışa aktarma**, JSON içe aktarma (cihazlar arası taşıma için)
- **Ana ekrana eklenebilir** ve **çevrimdışı** çalışır (service worker)

## Çalıştırma

Herhangi bir statik sunucu yeterli:

```bash
python3 -m http.server 8000
```

Ardından `http://localhost:8000` adresini açın. Telefonda denemek için aynı ağdan bilgisayarın IP adresine bağlanın
(service worker ve “ana ekrana ekle” için HTTPS veya `localhost` gerekir).

## Yayınlama (GitHub Pages)

Repo ayarlarında **Settings → Pages → Deploy from a branch** seçip bu dalı ve kök klasörü (`/`) seçmeniz yeterli.
Tüm yollar göreli olduğu için alt dizinde de çalışır.

Mobilde: sayfayı açın → iOS Safari'de **Paylaş → Ana Ekrana Ekle**, Android Chrome'da **Uygulamayı yükle**.

## Dosyalar

| Dosya | Açıklama |
|---|---|
| `index.html` | Arayüz iskeleti |
| `styles.css` | Responsive stiller (mobil: alt menü + FAB, masaüstü: yan menü) |
| `app.js` | Uygulama mantığı (durum, tarih hesapları, görünümler) |
| `sw.js` | Çevrimdışı önbellek; dosyaları değiştirince `CACHE` sürümünü artırın |
| `manifest.webmanifest`, `icons/` | PWA tanımı ve ikonlar |
