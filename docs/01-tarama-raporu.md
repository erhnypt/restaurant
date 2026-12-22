# Referans tarama raporu

Referans: `https://demo.codeandchill.store/tavola/` (ticari, lisanslı bir şablon). Bu rapor yalnızca **işlev ve kullanım akışı** envanteridir. Kod, görsel, metin, marka ve görsel kimlik kopyalanmaz.

## Genel kabuk
- Üstte sekmeli gezinme: Genel Bakış, Siparişler (mutfak), Salon, Rezervasyon, Menü, Stok, Personel, Raporlar; ayrıca Ayarlar.
- Solda hızlı eylem çubuğu: arama (⌘K komut paleti: sayfa, ürün, misafir, masa, fiş), yeni kayıt, bu geceki rezervasyonlar, bekleme listesi (rozet), "bugün tükendi" listesi, sayfa bağlantısı kopyala, satışları CSV indir, ayarlar, açık/koyu tema.
- Bildirimler ve aktivite akışı. Mobilde alt çubuk ve yatay kayan sekmeler.

## Ekranlar
### Genel Bakış
Günlük ciro (geçen haftaya göre), kuver / hedef, kişi başı ortalama; canlı servis grafiği (ciro / fiş, geçen hafta karşılaştırması); mutfak fişleri (Hazır / Pişiyor / Yeni, süre sayacı, tek tık ilerletme); salon doluluk halkası; yaklaşan rezervasyonlar (alerji etiketi, "Oturt"); en çok satanlar; azalan stok (sipariş ver); aktivite akışı.

### Mutfak panosu
Kanban: Yeni → Pişiyor → Hazır → Servis edildi (sürükle-bırak). Filtre: salon / paket / kurye, istasyon; arama; pano veya liste görünümü. Özet: açık fiş, ortalama süre, geciken. Fiş detayı çekmecesi: durum, zaman çizelgesi, kalem silme, garson. "Acil" işareti, mutfak notu. Yeni sipariş formu: tip, masa, müşteri adı, kalemler + adet, not.

### Salon planı
Bölümler (salon, teras, bar), masa yerleşimi ve durumları (boş, oturdu, yiyor, hesap, rezerve, temizleniyor), süre sayacı ve masa devir hedefi; bekleme listesi (sürükleyip masaya oturtma, tahmini süre); yaklaşanlar; garson bölgeleri ve "sıradaki garson".

### Rezervasyon ve misafirler
14 günlük şerit; masa × saat zaman çizelgesi ve liste; atanmamış rezervasyonlar; durumlar (alındı, onaylı, oturdu, bitti, gelmedi); misafir defteri (ziyaret, harcama, son ziyaret, alerji, VIP/düzenli/yeni etiketleri); 2 haftalık doluluk grafiği; rezervasyon kaynağı dağılımı.

### Menü
Kategoriler, arama, kart ve "mühendislik" (kârlılık/popülerlik) görünümü; fiyat, gıda maliyeti %, marj, 30 günlük satış; diyet etiketleri; hazırlık süresi; "bugün tükendi" anahtarı; yeni ürün.

### Stok ve tedarikçiler
Kategori filtreleri, "par altı" filtresi; eldeki / par seviyesi, kalan gün tahmini, birim maliyet, değer, hızlı sayım (+/−); satın alma siparişleri (yolda / teslim alındı); kategoriye göre stok değeri; tedarikçiler.

### Personel ve vardiya
Departman filtresi; şu an vardiyada olanlar; saat / kuver grafiği; haftalık vardiya çizelgesi; personel kartları (saat ücreti, haftalık saat, ödeme); işçilik maliyeti / ciro.

### Raporlar
7 / 30 / 90 gün; ciro grafiği (önceki dönemle), en iyi gün, günlük ortalama; kanal dağılımı; yoğun saat ısı haritası; prime cost (gıda + işçilik) ve hedef bandı; en çok ve en az satanlar; CSV dışa aktarma.

### Ayarlar
İşletme bilgisi; servis hedefleri (fiş süresi, masa devir, kuver hedefi, vergi, servis ücreti); açılış saatleri (öğle/akşam); bildirim tercihleri; tema; veri dışa aktarma.

## Referansta OLMAYAN, bizim eklememiz gerekenler
Referans tek restoranlı ve verisi tarayıcıda tutulan bir arayüz şablonudur. Kiralanabilir ürün için gerekenler: sunucu ve veritabanı, kimlik doğrulama ve roller, çok kiracılı yapı (alt alan adı), aylık abonelik ve ödeme takibi, platform yönetim paneli, denetim kaydı, yedekleme, KVKK uyumu, Android'in de kullanacağı sürümlü API.
