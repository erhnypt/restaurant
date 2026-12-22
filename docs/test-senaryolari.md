# Restoran uygulaması test senaryoları

Bu belge, 113 elle uygulanacak test senaryosu içerir: 69 yüksek, 37 orta, 7 düşük öncelikli.

- **Test adresi:** http://sultan.localhost:8080/
- **Dayanak:** `claude/ecstatic-archimedes-2vmado` dalı, `f2735de` commit'i. Aşağıdaki dosya yolları bu dala aittir; `main` dalında uygulama kodu yoktur.
- **Doğrulama durumu:** Senaryolar kod okunarak yazıldı, uygulama **çalıştırılmadı**. Beklenen sonuç ile ekran uyuşmazsa farkı not edin.
- **Kayıt:** Her senaryo için Geçti / Kaldı / Koşulamadı yazın; kalanlara ekran görüntüsü ekleyin.

**İçindekiler:** [Özet tablo](#özet-tablo) · [1. Ortak test verisi](#1-ortak-test-verisi) · [2. Senaryolar](#2-senaryolar) · [3. Uygulamada eksik / kısmi görünen özellikler](#3-uygulamada-eksik--kısmi-görünen-özellikler) · [4. Kod incelemesinde dikkat çeken şüpheli noktalar](#4-kod-incelemesinde-dikkat-çeken-şüpheli-noktalar)

## Özet tablo

| ID | Başlık | Öncelik |
|---|---|---|
| KUR-01 | Bölüm ve masaların oluşturulması | Yüksek |
| KUR-02 | Kategori, ürün ve reçetelerin girilmesi | Yüksek |
| KUR-03 | Beş garson dahil ekip ve kullanıcı hesapları | Yüksek |
| KUR-04 | Plan kullanıcı sınırı | Orta |
| KUR-05 | Masası veya ürünü olan kaydın silinmesi | Orta |
| KUR-06 | İşletme hedefleri ve bildirim tercihleri | Düşük |
| GRS-01 | Doğru bilgilerle giriş ve çıkış | Yüksek |
| GRS-02 | Hatalı şifre ve deneme sınırı | Yüksek |
| GRS-03 | İlk girişte zorunlu şifre değişikliği | Yüksek |
| GRS-04 | Garsonun gördüğü ekranlar | Yüksek |
| GRS-05 | Mutfak rolünün gördüğü ekranlar | Yüksek |
| GRS-06 | Kasiyer yetkileri | Yüksek |
| GRS-07 | Yetkinin sunucuda da denetlenmesi | Yüksek |
| GRS-08 | Müdürün sahip hesabına dokunamaması | Yüksek |
| GRS-09 | Son sahibin korunması | Yüksek |
| GRS-10 | Şifre sıfırlama bağlantısı | Orta |
| GRS-11 | İşten ayrılan garsonun hesabının kapatılması | Yüksek |
| GRS-12 | Tüm cihazlardan çıkış | Düşük |
| IZL-01 | Oturumun başka işletmede geçmemesi | Yüksek |
| IZL-02 | Başka işletmenin kaydına kimlikle erişim | Yüksek |
| IZL-03 | Arama ve canlı güncellemenin ayrılığı | Yüksek |
| IZL-04 | Var olmayan işletme adresi | Düşük |
| MAS-01 | Masaya oturtma ve masa durumları | Yüksek |
| MAS-02 | Masa taşıma | Yüksek |
| MAS-03 | Bekleme listesinden oturtma | Orta |
| MAS-04 | Yaklaşan rezervasyonlu masaya oturtma | Yüksek |
| MAS-05 | Kapasite üstü oturtma | Düşük |
| MAS-06 | Siparişsiz adisyonun iptali | Orta |
| SIP-01 | Masaya sipariş girme | Yüksek |
| SIP-02 | Aynı masaya ikinci sipariş | Yüksek |
| SIP-03 | Mutfak başlamadan kalem çıkarma | Yüksek |
| SIP-04 | Hazırlık başladıktan sonra kalem iptali yetkisi | Yüksek |
| SIP-05 | Paket sipariş | Yüksek |
| SIP-06 | Kurye siparişi | Yüksek |
| SIP-07 | Ürünü "tükendi" işaretleme | Yüksek |
| SIP-08 | Fiyat değişikliğinin açık adisyona etkisi | Yüksek |
| SIP-09 | Acil sipariş | Orta |
| SIP-10 | Ürün formu doğrulamaları | Orta |
| MTF-01 | Fişin uçtan uca ilerlemesi | Yüksek |
| MTF-02 | Adım atlama ve geri alma | Orta |
| MTF-03 | Geciken fiş uyarısı | Yüksek |
| MTF-04 | Karışık istasyonlu fiş ve filtreler | Orta |
| MTF-05 | Fiş iptali | Yüksek |
| MTF-06 | Fişe mutfak notu ekleme | Düşük |
| MTF-07 | Açık fiş ve ortalama hazırlık göstergeleri | Orta |
| STK-01 | Malzeme ve açılış stoklarının girilmesi | Yüksek |
| STK-02 | Stoğun "Başla" anında reçeteye göre düşmesi | Yüksek |
| STK-03 | Başlatılan fişi geri alma | Yüksek |
| STK-04 | İptalde malzemenin stoğa dönmesi | Yüksek |
| STK-05 | İptalde malzemenin zayi sayılması | Yüksek |
| STK-06 | Fişten tek kalemi iade ederek çıkarma | Orta |
| STK-07 | Kritik (par) seviye uyarısı | Yüksek |
| STK-08 | Stok bittiğinde sipariş ve eksi stok | Yüksek |
| STK-09 | Fiziksel sayım farkı | Yüksek |
| STK-10 | Fire girişi | Yüksek |
| STK-11 | Alışta ağırlıklı ortalama maliyet | Yüksek |
| STK-12 | Eksi stokta alış | Orta |
| STK-13 | Par altındakilerden satın alma siparişi | Yüksek |
| STK-14 | Eksik ve farklı fiyatlı teslim alma | Yüksek |
| STK-15 | Taslak düzenleme ve sipariş iptali | Orta |
| STK-16 | Geçmişi olan tedarikçi ve malzemenin korunması | Orta |
| STK-17 | Mutfağın stok yetkilerinin sınırı | Yüksek |
| STK-18 | Küçük miktarlarda ondalık doğruluğu | Orta |
| STK-19 | Reçetesiz ürün | Düşük |
| STK-20 | Reçete değişikliğinin sonraki satışlara etkisi | Orta |
| STK-21 | Kalan gün tahmini | Orta |
| KAS-01 | Nakit ödeme ve adisyonun kapanması | Yüksek |
| KAS-02 | Servisten önce tam ödeme | Yüksek |
| KAS-03 | Parçalı ödeme | Yüksek |
| KAS-04 | Kalandan fazla ödeme | Yüksek |
| KAS-05 | Yanlış ödemeyi iptal etme | Yüksek |
| KAS-06 | İndirim ve farklı KDV oranları | Yüksek |
| KAS-07 | İndirim sınırları | Yüksek |
| KAS-08 | Ödemesi alınmış fişin iptali | Yüksek |
| KAS-09 | Paket siparişin kapanması | Orta |
| KAS-10 | İş günü sınırı (05:00) | Orta |
| REZ-01 | Rezervasyon oluşturma ve onay | Yüksek |
| REZ-02 | Aynı masada çakışma | Yüksek |
| REZ-03 | Gelen misafiri oturtma ve kapanış | Yüksek |
| REZ-04 | Gelmedi ve geri alma | Orta |
| REZ-05 | Masasız rezervasyon uyarısı | Orta |
| REZ-06 | Geçmiş tarihe rezervasyon | Düşük |
| MSF-01 | Telefonla misafir eşleşmesi | Orta |
| MSF-02 | Ziyaret ve harcama toplamı | Orta |
| MSF-03 | KVKK veri silme | Yüksek |
| PER-01 | Beş garsona haftalık vardiya | Yüksek |
| PER-02 | Vardiya çakışması ve geçersiz mola | Yüksek |
| PER-03 | Gece yarısını aşan vardiya | Orta |
| PER-04 | Geçen haftayı kopyalama | Orta |
| PER-05 | Ayrılan personelin pasifleşmesi | Orta |
| ESZ-01 | Beş garsonlu tam servis akışı | Yüksek |
| ESZ-02 | İki garsonun aynı masayı aynı anda açması | Yüksek |
| ESZ-03 | Aynı adisyona iki garsonun sipariş eklemesi | Yüksek |
| ESZ-04 | Beş fişin aynı malzemeyi aynı anda düşmesi | Yüksek |
| ESZ-05 | Aynı fişe iki kişinin "Başla" demesi | Yüksek |
| ESZ-06 | Aynı hesaba çift ödeme | Yüksek |
| ESZ-07 | Ödeme sırasında yeni sipariş | Orta |
| ESZ-08 | Ürün tükenirken sipariş | Orta |
| ESZ-09 | Başka garsonun masasında işlem | Orta |
| RAP-01 | Gün sonu ciro ve kişi başı | Yüksek |
| RAP-02 | Kanal dağılımı | Yüksek |
| RAP-03 | Satış CSV'si | Yüksek |
| RAP-04 | En çok satanlar | Orta |
| RAP-05 | Prime cost | Orta |
| RAP-06 | Genel Bakış ile raporun tutarlılığı | Orta |
| ABN-01 | İşletmeyi askıya alma ve geri açma | Orta |
| ABN-02 | Plan yükseltmenin özellikleri açması | Orta |
| SNR-01 | Bağlantı kopması | Yüksek |
| SNR-02 | Çift tıklama | Yüksek |
| SNR-03 | Adet sınırı | Orta |
| SNR-04 | Türkçe karakter ve özel metin | Orta |
| SNR-05 | Kapanmış adisyonda işlem | Yüksek |
| SNR-06 | Telefon ve tablet görünümü | Orta |

## 1. Ortak test verisi

### 1.1 Koşum sırası ve ön koşullar

1. **Plan:** 5 garsonla toplam 10 hesap gerekir; Başlangıç planı 5 kullanıcıyla sınırlıdır. En az **Profesyonel** (15 kullanıcı, 40 masa) gerekir. RAP-04 ve RAP-05 için **İşletme** planı gerekir. Planınızı **Ayarlar** → **Abonelik**'te görebilirsiniz.
2. **Sıra:** STK-01 → KUR modülü → ESZ-01 → RAP → diğerleri.
3. **Stok:** STK senaryolarından önce ilgili malzemeyi **Sayım** ile yazılı başlangıç değerine getirin.
4. **Masa:** Her senaryoya boş masayla başlayın, sonunda adisyonu kapatın.
5. **Mevcut veri:** İşletmede daha önce girilmiş kayıt varsa toplamlar o kadar yüksek çıkar; artışı karşılaştırın.

> **Dikkat:** `infra/local.sh reset` komutu veritabanını siler; sultan işletmeniz ve bütün kayıtları da gider.

### 1.2 Personel ve kullanıcılar

| Ad | Rol | Giriş | Saat ücreti |
|---|---|---|---:|
| Sahip | İşletme sahibi | sahip hesabı / kendi şifreniz | — |
| Ayşe Aydın | Müdür | mudur@sultan.test | ₺300 |
| Can Öztürk | Kasiyer | kasa@sultan.test | ₺180 |
| Ahmet Yılmaz | Garson | garson1@sultan.test | ₺150 |
| Elif Demir | Garson | garson2@sultan.test | ₺150 |
| Mehmet Kaya | Garson | garson3@sultan.test | ₺150 |
| Zeynep Şahin | Garson | garson4@sultan.test | ₺150 |
| Burak Çelik | Garson | garson5@sultan.test | ₺150 |
| Hasan Usta | Mutfak (ızgara) | mutfak1@sultan.test | ₺250 |
| Fatma Koç | Mutfak (soğuk, tatlı) | mutfak2@sultan.test | ₺200 |

E-postalar uydurmadır; uygulama posta göndermediği için çalışır. Geçici şifreleri uygulama üretir, ilk girişte en az 10 karakterli yenisi belirlenir.

### 1.3 Bölüm ve masalar

| Bölüm | Masalar (koltuk) | Toplam |
|---|---|---|
| Salon | S1 (4), S2 (2), S3 (4), S4 (2), S5 (6), S6 (4) | 6 masa, 22 koltuk |
| Teras | T1 (2), T2 (4), T3 (4), T4 (2) | 4 masa, 12 koltuk |
| Bahçe | B1 (6), B2 (8) | 2 masa, 14 koltuk |
| **Toplam** |  | **12 masa, 48 koltuk** |

### 1.4 Menü

| Ürün | Kategori | İstasyon | Fiyat (KDV dahil) | KDV | Hazırlama |
|---|---|---|---:|---:|---:|
| Mercimek Çorbası | Çorbalar | Sıcak | ₺90 | %10 | 5 dk |
| Adana Kebap | Izgaralar | Izgara | ₺320 | %10 | 15 dk |
| Izgara Köfte | Izgaralar | Izgara | ₺280 | %10 | 12 dk |
| Tavuk Şiş | Izgaralar | Izgara | ₺240 | %10 | 12 dk |
| Pilav | Yan ürünler | Sıcak | ₺70 | %10 | 3 dk |
| Çoban Salata | Yan ürünler | Soğuk | ₺110 | %10 | 5 dk |
| Baklava | Tatlılar | Tatlı | ₺160 | %10 | 3 dk |
| Çay | İçecekler | Bar | ₺25 | %10 | 2 dk |
| Kutu Kola | İçecekler | Bar | ₺60 | %10 | 1 dk |
| Ayran | İçecekler | Bar | ₺40 | %10 | 1 dk |
| Su | İçecekler | Bar | ₺20 | %10 | 1 dk |
| Hatıra Fincanı | Hediyelik | Bar | ₺220 | %20 | 1 dk |

### 1.5 Stok ve tedarikçiler

Tedarikçiler: **Anadolu Et** (teslim 1 gün), **Yeşil Hal** (1 gün), **Bereket Gıda** (2 gün). "Par seviyesi", uygulamanın kritik stok eşiğidir; eldeki miktar bunun **altına** inince uyarı çıkar.

| Malzeme | Kategori | Tedarikçi | Açılış stoğu | Par | Birim maliyet | Değer |
|---|---|---|---:|---:|---:|---:|
| Dana kıyma | Et | Anadolu Et | 10 kg | 7 kg | ₺480 | ₺4.800 |
| Tavuk göğsü | Et | Anadolu Et | 8 kg | 3 kg | ₺200 | ₺1.600 |
| Pirinç | Kuru gıda | Bereket Gıda | 10 kg | 3 kg | ₺60 | ₺600 |
| Kırmızı mercimek | Kuru gıda | Bereket Gıda | 5 kg | 2 kg | ₺50 | ₺250 |
| Domates | Sebze | Yeşil Hal | 12 kg | 4 kg | ₺30 | ₺360 |
| Mevsim yeşillik | Sebze | Yeşil Hal | 3 kg | 1 kg | ₺80 | ₺240 |
| Pide ekmeği | Fırın | Bereket Gıda | 60 adet | 20 adet | ₺8 | ₺480 |
| Baklava (dilim) | Tatlı | Bereket Gıda | 40 adet | 12 adet | ₺25 | ₺1.000 |
| Çay (kuru) | İçecek | Bereket Gıda | 1 kg | 0,3 kg | ₺300 | ₺300 |
| Kola kutu | İçecek | Bereket Gıda | 48 adet | 24 adet | ₺20 | ₺960 |
| Ayran şişe | İçecek | Bereket Gıda | 48 adet | 24 adet | ₺12 | ₺576 |
| Su şişe | İçecek | Bereket Gıda | 60 adet | 24 adet | ₺5 | ₺300 |
| **Toplam** |  |  |  |  |  | **₺11.466** |

### 1.6 Reçeteler (1 porsiyon)

| Ürün | Reçete | Net fiyat | Gıda maliyeti | Marj |
|---|---|---:|---:|---:|
| Mercimek Çorbası | 0,08 kg Kırmızı mercimek, 1 adet Pide ekmeği | ₺81,82 | ₺12 | %85,3 |
| Adana Kebap | 0,2 kg Dana kıyma, 0,1 kg Domates, 1 adet Pide ekmeği | ₺290,91 | ₺107 | %63,2 |
| Izgara Köfte | 0,18 kg Dana kıyma, 0,05 kg Domates, 1 adet Pide ekmeği | ₺254,55 | ₺95,90 | %62,3 |
| Tavuk Şiş | 0,2 kg Tavuk göğsü, 0,1 kg Domates, 0,08 kg Pirinç | ₺218,18 | ₺47,80 | %78,1 |
| Pilav | 0,1 kg Pirinç | ₺63,64 | ₺6 | %90,6 |
| Çoban Salata | 0,2 kg Domates, 0,05 kg Mevsim yeşillik | ₺100 | ₺10 | %90,0 |
| Baklava | 4 adet Baklava (dilim) | ₺145,45 | ₺100 | %31,2 |
| Çay | 0,005 kg Çay (kuru) | ₺22,73 | ₺1,50 | %93,4 |
| Kutu Kola | 1 adet Kola kutu | ₺54,55 | ₺20 | %63,3 |
| Ayran | 1 adet Ayran şişe | ₺36,36 | ₺12 | %67,0 |
| Su | 1 adet Su şişe | ₺18,18 | ₺5 | %72,5 |
| Hatıra Fincanı | Reçetesiz | ₺183,33 | ₺0 | %100,0 |

## 2. Senaryolar

### Kurulum ve ayarlar (KUR)

STK-01 ile malzemeler girildikten sonra bu modülü koşun; diğer modüllerin verisini oluşturur.

#### KUR-01 — Bölüm ve masaların oluşturulması

**Öncelik:** Yüksek · **Rol:** Sahip veya Müdür

**Ön koşul:** Giriş yapıldı; plan en az Profesyonel (40 masa).

**Adımlar:**

1. **Salon** sekmesini açın, **Düzenle**'ye basın.
2. **Bölüm ekle** ile Salon, Teras ve Bahçe bölümlerini oluşturun.
3. **Masa ekle** ile bölüm 1.3'teki 12 masayı adı, koltuğu, şekli ve bölümüyle ekleyin.
4. **Düzenlemeyi bitir**'e basın.
5. Aynı bölümde "S1" adıyla bir masa daha eklemeyi deneyin.

**Test verisi:** Bölüm 1.3 masa tablosu

**Beklenen sonuç:**

- 12 masa planda, hepsi **Boş**. Boş masa göstergesi: 12 masa · 48 koltuk (önceden kayıtlı masa yoksa).
- İkinci S1 reddedilir: "Bu adla başka bir masa var."

#### KUR-02 — Kategori, ürün ve reçetelerin girilmesi

**Öncelik:** Yüksek · **Rol:** Sahip veya Müdür

**Ön koşul:** STK-01 tamamlandı (malzemeler kayıtlı).

**Adımlar:**

1. **Menü** → **Kategoriler** ile 1.4'teki kategorileri ekleyin.
2. **Yeni ürün** ile 12 ürünü fiyat, KDV oranı, istasyon ve hazırlık süresiyle girin.
3. Her üründe **Reçete (1 porsiyon)** altında **Malzeme ekle** ile 1.6'daki miktarları girin.
4. Adana Kebap'ı yeniden açıp Net fiyat, Gıda maliyeti ve Marj değerlerini okuyun.

**Test verisi:** Bölüm 1.4 ve 1.6

**Beklenen sonuç:**

- Adana Kebap: net fiyat ₺290,91, gıda maliyeti ₺107 (0,2×480 + 0,1×30 + 1×8), marj yaklaşık %63,2.
- Izgara Köfte gıda maliyeti ₺95,90; Baklava ₺100; Hatıra Fincanı reçetesiz olduğundan ₺0.

#### KUR-03 — Beş garson dahil ekip ve kullanıcı hesapları

**Öncelik:** Yüksek · **Rol:** Sahip

**Ön koşul:** Plan Profesyonel veya üstü (15 kullanıcı).

**Adımlar:**

1. **Personel** → **Personel ekle** ile 1.2'deki 9 kişiyi girin.
2. **Ayarlar** → **Kullanıcılar** → **Kullanıcı ekle** ile her biri için hesap açın; **Personel kaydı** alanında kendi kaydını seçin.
3. Her hesabın gösterilen **Geçici şifre**sini not edin.

**Test verisi:** Bölüm 1.2

**Beklenen sonuç:**

- 9 hesap açılır; sahiple birlikte 10 açık hesap görünür (sınır 15).
- Her hesap için geçici şifre bir kez gösterilir. Uygulama e-posta göndermez.

#### KUR-04 — Plan kullanıcı sınırı

**Öncelik:** Orta · **Rol:** Sahip

**Ön koşul:** İşletme Başlangıç planında (5 kullanıcı). Plan yalnızca platform panelinden değişir; bunun için ayrı bir deneme işletmesi kullanın.

**Adımlar:**

1. Toplam 5 kullanıcıya ulaşana kadar hesap açın.
2. Altıncı kullanıcıyı eklemeyi deneyin.
3. **Stok** ve **Personel** sekmelerine bakın.

**Test verisi:** Başlangıç: 5 kullanıcı, 15 masa

**Beklenen sonuç:**

- Altıncı kullanıcı reddedilir: "Planınızın sınırına ulaştınız."
- Stok ve Personel sekmeleri kilitlidir; açılınca "planınızda yok" ekranı gelir. Beş garsonlu senaryo bu yüzden Başlangıç planında kurulamaz.

#### KUR-05 — Masası veya ürünü olan kaydın silinmesi

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** KUR-01 ve KUR-02 tamamlandı.

**Adımlar:**

1. **Salon** → **Düzenle** → Teras için **Bölümü düzenle** → silmeyi deneyin.
2. **Menü** → **Kategoriler** → Izgaralar kategorisini silmeyi deneyin.

**Test verisi:** Teras (4 masa), Izgaralar (3 ürün)

**Beklenen sonuç:**

- "Masası olan bölüm silinemez."
- "Ürünü olan kategori silinemez."

#### KUR-06 — İşletme hedefleri ve bildirim tercihleri

**Öncelik:** Düşük · **Rol:** Müdür

**Adımlar:**

1. **Ayarlar** → **Hedefler** sekmesinde misafir hedefini 50 yapıp kaydedin.
2. **Genel Bakış**'ta "Misafir · hedef" kartına bakın.
3. **Ayarlar** → **Bildirimler**'de "Azalan stok"u kapatın, par altı malzeme varken zili kontrol edin; sonra yeniden açın.

**Test verisi:** Hedef 50

**Beklenen sonuç:**

- Genel Bakış yeni hedefi kullanır.
- Tercih kapalıyken azalan stok bildirimi çıkmaz, açılınca yeniden çıkar.

### Giriş ve yetki (GRS)

#### GRS-01 — Doğru bilgilerle giriş ve çıkış

**Öncelik:** Yüksek · **Rol:** Sahip

**Ön koşul:** http://sultan.localhost:8080 açık, oturum yok.

**Adımlar:**

1. Sahip hesabının e-postasını ve kendi şifrenizi yazıp **Giriş yap**'a basın.
2. Hesap menüsünden **Çıkış yap**'ı seçin.
3. Tarayıcıda geri tuşuna basın.

**Test verisi:** Sahip hesabı / kendi şifreniz

**Beklenen sonuç:**

- Giriş sonrası Genel Bakış açılır.
- Çıkıştan sonra giriş ekranı gelir; geri tuşu işletme verisini açmaz.

#### GRS-02 — Hatalı şifre ve deneme sınırı

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** Hesap mevcut. Engel kısa süre girişi durduracağı için diğer testlerden ayrı koşun.

**Adımlar:**

1. Yanlış şifreyle giriş yapın.
2. Kayıtlı olmayan bir e-postayla giriş yapın.
3. Aynı e-postayla 1 dakika içinde 10'dan fazla hatalı deneme yapın.

**Test verisi:** garson1@sultan.test

**Beklenen sonuç:**

- İlk iki durumda aynı mesaj: "E-posta veya şifre hatalı." (hesabın varlığı belli olmaz).
- Sınır aşılınca: "Çok fazla deneme. Lütfen biraz bekleyin."

#### GRS-03 — İlk girişte zorunlu şifre değişikliği

**Öncelik:** Yüksek · **Rol:** Garson (Ahmet)

**Ön koşul:** KUR-03 tamamlandı; geçici şifre elde.

**Adımlar:**

1. Geçici şifreyle giriş yapın.
2. "Şifrenizi değiştirin" sayfasında 9 karakterli yeni şifre deneyin.
3. En az 10 karakterli bir şifreyi iki alana yazıp **Şifreyi değiştir**'e basın.
4. Çıkıp eski geçici şifreyle tekrar deneyin.

**Test verisi:** 9 karakter / 12 karakter

**Beklenen sonuç:**

- Şifre değişmeden başka sayfaya geçilemez.
- 9 karakter kabul edilmez, 12 karakter kabul edilir.
- Geçici şifre artık çalışmaz.

#### GRS-04 — Garsonun gördüğü ekranlar

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** Garson hesabıyla giriş.

**Adımlar:**

1. Üst sekmeleri inceleyin.
2. Adres çubuğuna /raporlar ve /stok yazın.
3. S1 masasında açık adisyon açıp ödeme, indirim düğmelerini arayın.

**Beklenen sonuç:**

- Raporlar ve Stok kullanılamaz: "Bu sayfa için yetkiniz yok".
- Garson sipariş girer, masa taşır, hesap ister; **Ödeme al** ve **İndirim** yapamaz.

#### GRS-05 — Mutfak rolünün gördüğü ekranlar

**Öncelik:** Yüksek · **Rol:** Mutfak

**Ön koşul:** Mutfak hesabıyla giriş.

**Adımlar:**

1. Giriş sonrası açılan sayfaya bakın.
2. **Stok** sekmesini açın; Birim maliyet ve Değer sütunlarını arayın.
3. **Yeni sipariş** eylemini arayın.

**Test verisi:** mutfak1@sultan.test

**Beklenen sonuç:**

- Doğrudan Mutfak açılır.
- Stok miktarları görünür, maliyet ve değer görünmez.
- Mutfak yeni sipariş açamaz.

#### GRS-06 — Kasiyer yetkileri

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** Açık, ürünlü bir adisyon var.

**Adımlar:**

1. Adisyonda **Ödeme al**'ı açın.
2. **İndirim** düğmesini arayın.
3. /stok ve /raporlar adreslerini açın.

**Test verisi:** kasa@sultan.test

**Beklenen sonuç:**

- Ödeme alabilir ve sipariş iptal edebilir.
- İndirim uygulayamaz (yalnızca sahip ve müdür).
- Stok ve Raporlar için yetki uyarısı gelir.

#### GRS-07 — Yetkinin sunucuda da denetlenmesi

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** Garson oturumu açık.

**Adımlar:**

1. F12 ile tarayıcı konsolunu açın.
2. `fetch('/api/v1/users').then(r => r.json().then(b => console.log(r.status, b)))` komutunu çalıştırın.
3. Aynısını `/api/v1/inventory/ingredients` için yineleyin.

**Beklenen sonuç:**

- İki istek de 403 döner: "Bu işlem için yetkiniz yok." Yetki yalnızca düğme gizlemekten ibaret değildir.

#### GRS-08 — Müdürün sahip hesabına dokunamaması

**Öncelik:** Yüksek · **Rol:** Müdür

**Adımlar:**

1. **Ayarlar** → **Kullanıcılar**'da sahip hesabını düzenlemeyi deneyin.
2. Yeni kullanıcı eklerken "İşletme sahibi" rolünü seçmeyi deneyin.

**Beklenen sonuç:**

- Müdür sahip hesabını değiştiremez ve sahip rolü veremez.

#### GRS-09 — Son sahibin korunması

**Öncelik:** Yüksek · **Rol:** Sahip

**Ön koşul:** İşletmede tek sahip var.

**Adımlar:**

1. **Ayarlar** → **Kullanıcılar**'da kendi rolünüzü Müdür yapmayı deneyin.
2. Kendi hesabınızı kapatmayı deneyin.

**Beklenen sonuç:**

- Rol düşürme reddedilir: "Son işletme sahibi silinemez, pasifleştirilemez veya rolü düşürülemez."
- Kendi hesabını kapatma ya sunulmaz ya da "Kendi hesabınızı pasifleştiremezsiniz." ile reddedilir.

#### GRS-10 — Şifre sıfırlama bağlantısı

**Öncelik:** Orta · **Rol:** Müdür ve Garson

**Adımlar:**

1. Müdür, Elif'in hesabında **Şifre sıfırla**'ya basar ve bağlantıyı kopyalar.
2. Bağlantıyı gizli pencerede açıp yeni şifre belirleyin.
3. Aynı bağlantıyı ikinci kez açın.

**Test verisi:** garson2@sultan.test

**Beklenen sonuç:**

- Yeni şifreyle giriş yapılır.
- İkinci kullanım reddedilir: "Bağlantı geçersiz veya süresi dolmuş." Bağlantının ömrü 24 saattir.

#### GRS-11 — İşten ayrılan garsonun hesabının kapatılması

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Burak başka bir cihazda oturum açmış.

**Adımlar:**

1. Burak'ın hesabını **Düzenle** → **Hesap açık** anahtarını kapatıp kaydedin.
2. Burak'ın cihazında sayfayı yenileyip işlem yapmayı deneyin.
3. Burak yeniden giriş denesin. Test sonunda hesabı açın.

**Test verisi:** garson5@sultan.test

**Beklenen sonuç:**

- Burak'ın oturumu geçersizleşir, yeniden giremez.
- Eski siparişleri kayıtlarda kalır.

#### GRS-12 — Tüm cihazlardan çıkış

**Öncelik:** Düşük · **Rol:** Garson

**Ön koşul:** Aynı hesap iki tarayıcıda açık.

**Adımlar:**

1. Birinci tarayıcıda **Ayarlar** → **Hesabım** → **Tüm cihazlardan çıkış yap**'a basın.
2. İkinci tarayıcıda işlem yapın.

**Beklenen sonuç:**

- İkinci tarayıcı giriş ekranına düşer (kısa süreli erişim anahtarı nedeniyle birkaç dakika gecikebilir; gecikmeyi not edin).

### İşletmeler arası izolasyon (IZL)

Demo işletmeleri kod dalındaki README ile gelir: http://demo.localhost:8080 ve http://ikinci.localhost:8080. Demo giriş bilgileri aynı README'dedir.

#### IZL-01 — Oturumun başka işletmede geçmemesi

**Öncelik:** Yüksek · **Rol:** Sahip

**Ön koşul:** sultan işletmesinde oturum açık.

**Adımlar:**

1. Aynı tarayıcıda http://ikinci.localhost:8080 adresini açın.
2. sultan hesabınızın bilgileriyle orada giriş yapmayı deneyin.

**Beklenen sonuç:**

- ikinci işletmesi giriş ekranını gösterir; oturum taşınmaz.
- sultan hesabı orada "E-posta veya şifre hatalı." alır.

#### IZL-02 — Başka işletmenin kaydına kimlikle erişim

**Öncelik:** Yüksek · **Rol:** Sahip

**Ön koşul:** İki işletmede de oturum açılabiliyor.

**Adımlar:**

1. sultan'da bir adisyon açın; F12 → Ağ sekmesinden /api/v1/checks/… adresindeki kimliği kopyalayın.
2. ikinci işletmesinde oturumluyken konsolda `fetch('/api/v1/checks/<kimlik>').then(r => r.json().then(b => console.log(r.status, b)))` çalıştırın.

**Test verisi:** Kopyalanan kimlik

**Beklenen sonuç:**

- 404 ve "Kayıt bulunamadı." döner. Adisyonun hiçbir bilgisi görünmez.

#### IZL-03 — Arama ve canlı güncellemenin ayrılığı

**Öncelik:** Yüksek · **Rol:** Sahip

**Ön koşul:** sultan ve ikinci ayrı pencerelerde açık.

**Adımlar:**

1. ikinci penceresinde **Ara** ile "Adana Kebap" ve "S5" arayın.
2. sultan'da S5'e sipariş girin; ikinci penceresinin Mutfak ekranını izleyin.

**Beklenen sonuç:**

- sultan'a ait ürün, masa veya fiş sonuçlarda çıkmaz.
- ikinci mutfağına fiş düşmez. (İki işletmede aynı adlı kendi kaydı varsa bu bir sızıntı değildir.)

#### IZL-04 — Var olmayan işletme adresi

**Öncelik:** Düşük · **Rol:** Ziyaretçi

**Adımlar:**

1. http://olmayan-isletme.localhost:8080 adresini açın.

**Beklenen sonuç:**

- "İşletme bulunamadı" görünür, giriş yapılamaz.

### Salon ve masa (MAS)

#### MAS-01 — Masaya oturtma ve masa durumları

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** S1 boş.

**Adımlar:**

1. **Salon** → S1'e dokunun, Kişi = 4, **Masaya oturt**.
2. 2× Çay ekleyip **Mutfağa gönder**.
3. **Hesap iste**'ye basın.
4. Kasiyer ₺50 nakit alsın; fişi Başla → Hazır → Servis et yapın.
5. Masa çekmecesinde **Temizlendi**'ye basın.

**Test verisi:** 2× Çay = ₺50

**Beklenen sonuç:**

- Durumlar sırasıyla: Oturdu → Serviste → Hesap istendi → Temizlenecek → Boş.
- Son adımda "Masa hazır." bildirimi çıkar.

#### MAS-02 — Masa taşıma

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** S2'de siparişi olan açık adisyon; T2 boş, T3'te başka açık adisyon.

**Adımlar:**

1. S2 adisyonunda **Masayı taşı** → listede T3'ü arayın.
2. T2'yi seçip **Taşı**'ya basın.
3. Mutfak ekranındaki fişe bakın.

**Test verisi:** 1× Izgara Köfte = ₺280

**Beklenen sonuç:**

- Dolu T3 listede yer almaz.
- Adisyon aynı numara ve ₺280 toplamla T2'dedir; S2 "Temizlenecek" olur.
- Mutfak fişinde masa T2 görünür.

#### MAS-03 — Bekleme listesinden oturtma

**Öncelik:** Orta · **Rol:** Garson

**Ön koşul:** S4 boş.

**Adımlar:**

1. **Bekleme listesi** kartında **Ekle** → ad, 2 kişi, 15 dk → **Listeye ekle**.
2. **Masa seç** ile S4'ü seçin (ikinci bir kayıtla sürükle-bırakı da deneyin).

**Test verisi:** "Kerem B.", 2 kişi, 15 dk

**Beklenen sonuç:**

- Bekleyen grup sayısı 1 artar, oturtunca 1 azalır.
- S4'te 2 kişilik adisyon açılır.

#### MAS-04 — Yaklaşan rezervasyonlu masaya oturtma

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** T4 için 60 dakika sonrasına onaylı rezervasyon var.

**Adımlar:**

1. T4'e dokunup **Masaya oturt**.
2. Uyarıda **Vazgeç**'e, ikinci denemede **Yine de oturt**'a basın.

**Test verisi:** Rezervasyon: şimdi + 60 dk

**Beklenen sonuç:**

- T4 oturtmadan önce "Rezerve" görünür.
- "Masa rezerve" uyarısı çıkar; Vazgeç adisyon açmaz, Yine de oturt açar.

#### MAS-05 — Kapasite üstü oturtma

**Öncelik:** Düşük · **Rol:** Garson

**Ön koşul:** S2 (2 koltuk) boş.

**Adımlar:**

1. S2'ye 5 kişi oturtun.

**Test verisi:** 5 kişi / 2 koltuk

**Beklenen sonuç:**

- Mevcut davranış: engellenmez, 5/2 kişi görünür. Uyarı isteyip istemediğinize karar verin (bkz. eksikler).

#### MAS-06 — Siparişsiz adisyonun iptali

**Öncelik:** Orta · **Rol:** Kasiyer

**Ön koşul:** S6'da siparişsiz açık adisyon.

**Adımlar:**

1. S6 → **Adisyonu iptal et** → gerekçe yazın ve onaylayın.
2. Siparişi olan başka bir adisyonda aynı düğmeyi arayın.

**Test verisi:** Gerekçe: "Misafir vazgeçti"

**Beklenen sonuç:**

- Adisyon iptal olur; S6 boşalır; ciroya girmez.
- İptal edilmemiş fişi olan adisyonda düğme görünmez.

### Sipariş ve menü (SIP)

#### SIP-01 — Masaya sipariş girme

**Öncelik:** Yüksek · **Rol:** Garson (Ahmet)

**Ön koşul:** S1 boş.

**Adımlar:**

1. S1'e 4 kişi oturtun.
2. **Sipariş ekle** ile ürünleri seçin; bir Adana için "Mutfağa not" alanına "soğansız" yazın.
3. **Mutfağa gönder**.
4. Mutfak ekranını başka cihazda izleyin.

**Test verisi:** 2× Mercimek Çorbası, 2× Adana Kebap, 2× Ayran

**Beklenen sonuç:**

- "Sipariş mutfağa gönderildi." görünür. Toplam 2×90 + 2×320 + 2×40 = **₺900**, içindeki KDV ₺81,82.
- Fiş, sayfa yenilenmeden mutfakta **Yeni** sütununa düşer; not görünür; garson Ahmet olarak kayıtlıdır.

#### SIP-02 — Aynı masaya ikinci sipariş

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** SIP-01 açık adisyonu duruyor.

**Adımlar:**

1. S1'e yeni ürünleri ekleyip gönderin.
2. **Hesap iste**'ye basın, ardından 1× Su daha gönderin.

**Test verisi:** 1× Baklava, 4× Çay; sonra 1× Su

**Beklenen sonuç:**

- İkinci sipariş ayrı fiş numarası alır; adisyon ₺900 + ₺260 = ₺1.160.
- Su sonrası ₺1.180. Yeni sipariş hesap isteğini kaldırır, masa "Serviste"ye döner.

#### SIP-03 — Mutfak başlamadan kalem çıkarma

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** "Yeni" durumunda fiş: 1× Adana Kebap, 1× Ayran.

**Adımlar:**

1. Ayran satırındaki çöp kutusu → **Çıkar**.
2. Adana Kebap'ı da çıkarın.

**Test verisi:** ₺320 + ₺40

**Beklenen sonuç:**

- Ayran çıkınca toplam ₺320.
- Son kalem de çıkınca fiş iptal olur ve mutfaktan kalkar; toplam ₺0. Stok hiç değişmez.

#### SIP-04 — Hazırlık başladıktan sonra kalem iptali yetkisi

**Öncelik:** Yüksek · **Rol:** Garson, Kasiyer

**Ön koşul:** "Hazırlanıyor" fiş: 1× Izgara Köfte, 1× Ayran.

**Adımlar:**

1. Garson kalemi çıkarmayı denesin.
2. Kasiyer Ayran'ı gerekçeyle çıkarsın.

**Test verisi:** ₺280 + ₺40

**Beklenen sonuç:**

- Garsonda çıkarma sunulmaz.
- Kasiyer çıkarınca toplam ₺280 olur; işlem Son etkinlik'te görünür.

#### SIP-05 — Paket sipariş

**Öncelik:** Yüksek · **Rol:** Garson

**Adımlar:**

1. **Yeni sipariş** → **Paket**.
2. Müşteri adını boş bırakıp göndermeyi deneyin.
3. Adı yazıp ürünlerle gönderin.

**Test verisi:** 2× Adana Kebap, 2× Kutu Kola; "Selin A."

**Beklenen sonuç:**

- Ad boşken "Müşteri adını yazın."
- Toplam ₺760; Salon sayfasındaki "Paket ve kurye" kartında ve mutfakta Paket kanalıyla görünür; masa işgal etmez.

#### SIP-06 — Kurye siparişi

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Adımlar:**

1. **Yeni sipariş** → **Kurye**; adresi boş bırakıp deneyin.
2. Adresi yazıp gönderin.

**Test verisi:** 1× Tavuk Şiş, 1× Mercimek Çorbası, 1× Ayran; adres: Deneme Sok. No 1

**Beklenen sonuç:**

- "Teslimat adresini yazın." uyarısı gelir.
- Adresle kabul edilir; toplam ₺370. Teslimat ücreti alanı yoktur.

#### SIP-07 — Ürünü "tükendi" işaretleme

**Öncelik:** Yüksek · **Rol:** Mutfak, Garson

**Ön koşul:** Baklava satışta.

**Adımlar:**

1. Mutfak, **Tükendi işaretle** ile Baklava'yı işaretlesin.
2. Garson Baklava sipariş etmeyi denesin.
3. Garson ekranı işaretlemeden önce ürünü seçmiş durumda ise göndermeyi denesin.
4. İşareti kaldırıp yeniden deneyin.

**Test verisi:** Baklava

**Beklenen sonuç:**

- Ürün seçilemez; önceden seçilmişse "Ürün bugün için tükendi."
- Bildirimde "Baklava bugün için tükendi." çıkar.
- İşaret bir iş günü geçerlidir, ertesi gün (05:00 sonrası) kendiliğinden kalkar.

#### SIP-08 — Fiyat değişikliğinin açık adisyona etkisi

**Öncelik:** Yüksek · **Rol:** Müdür, Garson

**Ön koşul:** S3'te 1× Adana Kebap (₺320) siparişi var.

**Adımlar:**

1. Müdür Adana fiyatını ₺350 yapsın.
2. S3 toplamına bakın, sonra 1× Adana daha ekleyin.
3. Fiyatı ₺320'ye geri alın.

**Test verisi:** ₺320 → ₺350

**Beklenen sonuç:**

- Eski kalem ₺320 kalır, yeni kalem ₺350'dir; toplam ₺670.

#### SIP-09 — Acil sipariş

**Öncelik:** Orta · **Rol:** Garson

**Ön koşul:** Mutfakta en az iki "Yeni" fiş var.

**Adımlar:**

1. **Acil** işaretli bir sipariş gönderin.

**Test verisi:** 1× Çay

**Beklenen sonuç:**

- Fiş, daha yeni olmasına rağmen Yeni sütununun en üstünde ve acil işaretlidir.

#### SIP-10 — Ürün formu doğrulamaları

**Öncelik:** Orta · **Rol:** Müdür

**Adımlar:**

1. Yeni ürünü adsız, sonra fiyatsız kaydetmeyi deneyin.
2. Reçeteye Domates'i iki kez ekleyin.
3. Bir malzemenin miktarını 0 bırakın.

**Beklenen sonuç:**

- Sırasıyla: "Ürün adı gerekli.", "Geçerli bir fiyat girin.", "Aynı malzeme birden fazla kez eklenmiş.", "Her satırda malzeme ve sıfırdan büyük miktar olmalı."

### Mutfak ekranı (MTF)

#### MTF-01 — Fişin uçtan uca ilerlemesi

**Öncelik:** Yüksek · **Rol:** Mutfak

**Ön koşul:** "Yeni" sütununda bir fiş var.

**Adımlar:**

1. **Mutfak** → fişte **Başla**, **Hazır**, **Servis et**'e sırayla basın.
2. Garson ekranında aynı fişin rozetini izleyin.

**Test verisi:** 1× Izgara Köfte

**Beklenen sonuç:**

- Fiş Yeni → Hazırlanıyor → Hazır → Servis edildi sütunlarında ilerler; garson ekranı yenilenmeden güncellenir.
- Hazır olduğunda garson **Servis edildi** düğmesini görür.

#### MTF-02 — Adım atlama ve geri alma

**Öncelik:** Orta · **Rol:** Mutfak

**Ön koşul:** Bir "Yeni" fiş var.

**Adımlar:**

1. Fişi doğrudan Hazır sütununa sürükleyin.
2. **Başla**'ya basın, … menüsünden **Bir adım geri al**'ı seçin.

**Beklenen sonuç:**

- "Fiş tek adım ilerletilebilir veya geri alınabilir." uyarısı; fiş yerinde kalır.
- Geri alınca Yeni'ye döner ve düşülen stok geri gelir (STK-03).

#### MTF-03 — Geciken fiş uyarısı

**Öncelik:** Yüksek · **Rol:** Mutfak

**Ön koşul:** Hazırlama hedefi 15 dk.

**Adımlar:**

1. Bir fişi 16 dakika bekletin.
2. Geciken göstergesine ve zile bakın.
3. Fişi **Hazır** yapın.

**Test verisi:** 16 dk bekleme

**Beklenen sonuç:**

- Geciken sayısı 1 artar; bildirim "N numaralı fiş X dakikadır bekliyor."
- Hazır olan fiş gecikenlerden çıkar.

#### MTF-04 — Karışık istasyonlu fiş ve filtreler

**Öncelik:** Orta · **Rol:** Mutfak

**Adımlar:**

1. 1× Adana Kebap (Izgara) + 1× Çoban Salata (Soğuk) + 1× Çay (Bar) siparişi verin.
2. **İstasyon** seçiminde Izgara, Soğuk ve Bar'ı ayrı ayrı seçin; Kanal ve aramayı da deneyin.
3. Soğuk seçiliyken **Başla**'ya basın.

**Test verisi:** 3 istasyon, tek fiş

**Beklenen sonuç:**

- Fiş üç istasyon filtresinde de bulunur.
- Durum tüm fişe aittir: Soğuk'ta başlatılınca Izgara için de "Hazırlanıyor" olur (bkz. eksikler).

#### MTF-05 — Fiş iptali

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** "Yeni" bir fiş: 1× Tavuk Şiş; aynı adisyonda ₺70'lik Pilav fişi.

**Adımlar:**

1. Fişi açın → **Fişi iptal et** → gerekçe → **İptal et**.
2. Mutfak rolüyle iptal düğmesini arayın.

**Test verisi:** ₺240 + ₺70 = ₺310

**Beklenen sonuç:**

- Adisyon ₺310'dan ₺70'e iner; fiş panodan kalkar.
- Mutfak rolü fiş iptal edemez.

#### MTF-06 — Fişe mutfak notu ekleme

**Öncelik:** Düşük · **Rol:** Garson, Mutfak

**Ön koşul:** Açık bir fiş var.

**Adımlar:**

1. Fişi açıp notu değiştirin → **Notu kaydet**.

**Test verisi:** "Fıstık alerjisi var"

**Beklenen sonuç:**

- Not diğer cihazlarda yenilenmeden görünür.

#### MTF-07 — Açık fiş ve ortalama hazırlık göstergeleri

**Öncelik:** Orta · **Rol:** Mutfak

**Ön koşul:** Göstergelerin ilk değerlerini not edin.

**Adımlar:**

1. 3 yeni fiş açın; birini servis edin.

**Test verisi:** 3 fiş

**Beklenen sonuç:**

- Açık fiş önce 3 artar, servis sonrası net artış 2 olur.
- Ortalama hazırlık, bugün hazır olan fişlerin giriş–hazır süresinin ortalamasıdır.

### Stok ve reçete (STK)

Her senaryo kendi başlangıç stoğunu verir: önce **Stok** → **Malzemeler** → miktara dokunup **Sayım** ile o değere getirin. Böylece senaryolar istenen sırayla koşulabilir.

#### STK-01 — Malzeme ve açılış stoklarının girilmesi

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Tedarikçiler eklendi.

**Adımlar:**

1. **Stok** → **Tedarikçiler**'de 1.5'teki 3 firmayı ekleyin.
2. **Malzemeler** → **Yeni malzeme** ile 12 malzemeyi açılış stoğu, par ve maliyetle girin.
3. Raftaki stok göstergesine ve **Hareketler** sekmesine bakın.

**Test verisi:** Bölüm 1.5

**Beklenen sonuç:**

- Raftaki stok değeri **₺11.466** (yalnızca bu 12 malzeme varsa).
- Par altında: 0. Her malzeme için "Sayım" türünde, "Açılış stoğu" notlu bir hareket vardır.

#### STK-02 — Stoğun "Başla" anında reçeteye göre düşmesi

**Öncelik:** Yüksek · **Rol:** Garson, Mutfak

**Ön koşul:** Dana kıyma 10, Domates 12, Pide 60, Yeşillik 3.

**Adımlar:**

1. Garson siparişi gönderir; stoklara bakın.
2. Mutfak **Başla**'ya basar; stoklara yeniden bakın.
3. **Hazır** ve **Servis et** sonrası yine bakın.

**Test verisi:** 2× Adana Kebap, 1× Çoban Salata

**Beklenen sonuç:**

- Gönderince stok **değişmez**.
- Başla sonrası: Dana kıyma 10 − 2×0,2 = **9,6 kg**; Domates 12 − (2×0,1 + 0,2) = **11,6 kg**; Pide 60 − 2 = **58**; Yeşillik 3 − 0,05 = **2,95 kg**.
- Hazır ve Servis'te yeni düşüm olmaz. Hareketlerde dört "Satış" kaydı vardır.

#### STK-03 — Başlatılan fişi geri alma

**Öncelik:** Yüksek · **Rol:** Mutfak

**Ön koşul:** Tavuk göğsü 8, Pirinç 10, Domates 12.

**Adımlar:**

1. 2× Tavuk Şiş fişini başlatın.
2. … → **Bir adım geri al**.
3. Yeniden **Başla**.

**Test verisi:** 2× Tavuk Şiş

**Beklenen sonuç:**

- Başla: Tavuk 7,6; Pirinç 9,84; Domates 11,8.
- Geri al: 8 / 10 / 12 ("Satış iadesi" hareketleri).
- İkinci Başla: yeniden 7,6 / 9,84 / 11,8; çift düşüm yok.

#### STK-04 — İptalde malzemenin stoğa dönmesi

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** Dana kıyma 10; 3× Izgara Köfte fişi başlatılmış (kıyma 9,46).

**Adımlar:**

1. Fişi iptal edin, **Malzemeyi stoğa geri ver** açık olsun.

**Test verisi:** 3 × 0,18 = 0,54 kg

**Beklenen sonuç:**

- Kıyma 9,46 → **10 kg**. Hareket türü "Satış iadesi".

#### STK-05 — İptalde malzemenin zayi sayılması

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** Dana kıyma 10; 3× Izgara Köfte fişi başlatılmış (kıyma 9,46).

**Adımlar:**

1. Fişi iptal edin, **Malzemeyi stoğa geri ver** kapalı olsun.

**Test verisi:** 3 × 0,18 = 0,54 kg

**Beklenen sonuç:**

- Kıyma **9,46 kg** kalır, adisyon tutarı düşer.
- Kayıp "Fire" olarak değil "Satış" hareketi olarak görünür.

#### STK-06 — Fişten tek kalemi iade ederek çıkarma

**Öncelik:** Orta · **Rol:** Kasiyer

**Ön koşul:** Dana kıyma 10, Ayran 48. Fiş: 2× Adana Kebap + 2× Ayran, başlatılmış (kıyma 9,6; ayran 46).

**Adımlar:**

1. Ayran satırını stoğa geri vererek çıkarın.

**Test verisi:** ₺640 + ₺80 = ₺720

**Beklenen sonuç:**

- Ayran 48'e döner, kıyma 9,6 kalır; toplam ₺640.

#### STK-07 — Kritik (par) seviye uyarısı

**Öncelik:** Yüksek · **Rol:** Garson, Mutfak, Müdür

**Ön koşul:** Dana kıyma 7,2 kg (par 7).

**Adımlar:**

1. 1× Adana Kebap gönderip başlatın.
2. Bir 1× Adana Kebap daha başlatın.
3. Mutfak ve garson hesaplarında zile bakın.

**Test verisi:** Her porsiyon 0,2 kg

**Beklenen sonuç:**

- İlk fiş: 7,0 kg; par değerine eşit olduğundan uyarı **yok**.
- İkinci fiş: 6,8 kg; "Dana kıyma azaldı." uyarısı, "Yalnızca par altı" listesinde ve Genel Bakış'taki Azalan stok'ta görünür.
- Uyarı sahip, müdür ve mutfağa gider; garsona gitmez.

#### STK-08 — Stok bittiğinde sipariş ve eksi stok

**Öncelik:** Yüksek · **Rol:** Garson, Mutfak

**Ön koşul:** Baklava (dilim) 4 adet (par 12).

**Adımlar:**

1. 1× Baklava gönderip başlatın.
2. 1× Baklava daha gönderip başlatın.

**Test verisi:** Porsiyon = 4 dilim

**Beklenen sonuç:**

- İlk fiş: 0 adet, "Baklava (dilim) tükendi."
- İkinci sipariş **engellenmez**; stok −4 olur ve "Eksi" etiketi çıkar.
- Ürünü durdurmak için "Tükendi işaretle" elle yapılmalıdır (bkz. eksikler).

#### STK-09 — Fiziksel sayım farkı

**Öncelik:** Yüksek · **Rol:** Mutfak

**Ön koşul:** Domates 12 kg.

**Adımlar:**

1. Domates'te **Sayım** → 11,35 → Not → **Kaydet**.

**Test verisi:** Not: "Akşam sayımı"

**Beklenen sonuç:**

- Kaydetmeden önce "Fark: -0,65 kg" görünür.
- Stok 11,35 kg; hareketlerde kullanıcı ve notla −0,65 "Sayım" kaydı.

#### STK-10 — Fire girişi

**Öncelik:** Yüksek · **Rol:** Mutfak

**Ön koşul:** Mevsim yeşillik 3 kg.

**Adımlar:**

1. **Fire** → 0,4 → **Kaydet**.
2. Fire miktarını 0 girmeyi deneyin.

**Test verisi:** 0,4 kg

**Beklenen sonuç:**

- Stok 2,6 kg; −0,4 "Fire" hareketi.
- 0 miktarla Kaydet etkin olmaz.

#### STK-11 — Alışta ağırlıklı ortalama maliyet

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Dana kıyma 10 kg, birim maliyet ₺480. Test sonunda maliyeti ₺480'e geri alın.

**Adımlar:**

1. **Alış** → 5 kg, birim maliyet ₺540 → **Kaydet**.
2. Menü'de Adana Kebap maliyetine bakın.

**Test verisi:** 5 kg × ₺540

**Beklenen sonuç:**

- Stok 15 kg; maliyet (10×480 + 5×540) / 15 = **₺500**.
- Adana gıda maliyeti ₺107 → 0,2×500 + 3 + 8 = **₺111**.

#### STK-12 — Eksi stokta alış

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** Baklava (dilim) −4 adet (STK-08 sonrası), maliyet ₺25.

**Adımlar:**

1. **Alış** → 20 adet, ₺26.

**Test verisi:** 20 × ₺26

**Beklenen sonuç:**

- Stok 16 adet. Eldeki sıfırın altında olduğu için maliyet ortalama alınmadan **₺26** olur.

#### STK-13 — Par altındakilerden satın alma siparişi

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Dana kıyma 2 kg (par 7), Tavuk göğsü 1 kg (par 3), Kola kutu 10 adet (par 24).

**Adımlar:**

1. **Satın alma** → yeni sipariş → tedarikçi **Anadolu Et** → **Par altındakileri ekle (2)**.
2. **Sipariş ver**; sonra **Teslim al** ile miktarları değiştirmeden onaylayın.

**Test verisi:** Birim fiyatlar: kıyma ₺480, tavuk ₺200

**Beklenen sonuç:**

- Yalnızca seçilen tedarikçinin malzemeleri önerilir: kıyma 5 kg, tavuk 2 kg. Kola (Bereket Gıda) önerilmez.
- Tutar 5×480 + 2×200 = **₺2.800**. Yolda iken stok değişmez.
- Teslimde "Teslim alındı; stok güncellendi."; kıyma 7 kg, tavuk 3 kg; ikisi de par altı listesinden çıkar.

#### STK-14 — Eksik ve farklı fiyatlı teslim alma

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Tavuk göğsü 8 kg, maliyet ₺200. 10 kg × ₺210 sipariş "Yolda".

**Adımlar:**

1. **Teslim al** → miktarı 8 kg, fiyatı ₺220 yapıp onaylayın.

**Test verisi:** 8 kg × ₺220 = ₺1.760

**Beklenen sonuç:**

- Stok 16 kg; maliyet (8×200 + 8×220)/16 = **₺210**.
- Sipariş tamamen "Teslim alındı" olur; eksik 2 kg takip edilmez (bkz. eksikler).

#### STK-15 — Taslak düzenleme ve sipariş iptali

**Öncelik:** Orta · **Rol:** Müdür

**Adımlar:**

1. **Taslak kaydet**, düzenleyin, **Sipariş ver**; düzenlemeyi yeniden deneyin.
2. **İptal et**.

**Test verisi:** Pirinç 5 kg × ₺60 = ₺300

**Beklenen sonuç:**

- Yalnızca Taslak düzenlenebilir.
- İptal edilen sipariş stoğu değiştirmez ve teslim alınamaz.

#### STK-16 — Geçmişi olan tedarikçi ve malzemenin korunması

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** STK-13 tamamlandı.

**Adımlar:**

1. Satın almada kullanılan tedarikçiyi silmeyi deneyin.
2. Dana kıyma'nın birimini "adet" yapmayı deneyin.
3. Yeni "Deneme malzemesi" ekleyip 1 hareket girin, sonra **Kaldır**.

**Beklenen sonuç:**

- "Satın alma geçmişi olan tedarikçi silinemez."
- "Hareketi veya reçetesi olan malzemenin birimi değiştirilemez."
- Deneme malzemesi silinmez, pasifleşir; **Pasifler** işaretlenince görünür.

#### STK-17 — Mutfağın stok yetkilerinin sınırı

**Öncelik:** Yüksek · **Rol:** Mutfak

**Adımlar:**

1. Sayım penceresinde türleri inceleyin.
2. Yeni malzeme ve satın alma siparişi eklemeyi arayın.

**Beklenen sonuç:**

- Sayım ve Fire vardır, Alış yoktur.
- Malzeme, tedarikçi ve satın alma oluşturamaz; maliyet görmez.

#### STK-18 — Küçük miktarlarda ondalık doğruluğu

**Öncelik:** Orta · **Rol:** Garson, Mutfak

**Ön koşul:** Çay (kuru) 1 kg.

**Adımlar:**

1. 12× Çay sipariş edip başlatın.

**Test verisi:** 12 × 0,005 = 0,06 kg

**Beklenen sonuç:**

- Stok tam **0,94 kg**; yuvarlama kalıntısı yok.

#### STK-19 — Reçetesiz ürün

**Öncelik:** Düşük · **Rol:** Garson, Mutfak

**Ön koşul:** Hatıra Fincanı reçetesiz.

**Adımlar:**

1. 1× Hatıra Fincanı sipariş edip başlatın.

**Test verisi:** ₺220

**Beklenen sonuç:**

- Satış yapılır, hiçbir stok hareketi oluşmaz.

#### STK-20 — Reçete değişikliğinin sonraki satışlara etkisi

**Öncelik:** Orta · **Rol:** Müdür, Mutfak

**Ön koşul:** Pirinç 10 kg; Pilav reçetesi 0,1 kg.

**Adımlar:**

1. 1× Pilav başlatın.
2. Reçeteyi 0,12 kg yapın; 1× Pilav daha başlatın.
3. Reçeteyi 0,1'e döndürün.

**Test verisi:** 0,1 + 0,12

**Beklenen sonuç:**

- Stok 9,9 → **9,78 kg**. İlk satışın hareketi değişmez.

#### STK-21 — Kalan gün tahmini

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** Yeni malzeme "Test Limon" 35 adet; reçetesi 2 Test Limon olan yeni ürün "Test Limonata" ₺50.

**Adımlar:**

1. 7× Test Limonata sipariş edip başlatın.
2. Kalan gün sütununa bakın.

**Test verisi:** 7 × 2 = 14 adet

**Beklenen sonuç:**

- Stok 21 adet; 14 günlük ortalama 14/14 = 1 adet/gün → **21 gün**.

### Kasa ve ödeme (KAS)

#### KAS-01 — Nakit ödeme ve adisyonun kapanması

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** S1'de servis edilmiş fiş.

**Adımlar:**

1. S1 → **Ödeme al** → Nakit; Tutar alanının kalanı önerdiğini görün → onaylayın.

**Test verisi:** 2× Mercimek Çorbası, 2× Adana Kebap, 2× Ayran = ₺900

**Beklenen sonuç:**

- Kalan ₺900 → ₺0; tüm fişler servis edildiğinden adisyon kapanır, masa "Temizlenecek" olur.
- İçindeki KDV ₺81,82.

#### KAS-02 — Servisten önce tam ödeme

**Öncelik:** Yüksek · **Rol:** Kasiyer, Garson

**Ön koşul:** Fişi "Hazırlanıyor" olan ₺280'lik adisyon.

**Adımlar:**

1. Tamamını ödeyin.
2. Fişi Hazır ve Servis edildi yapın.

**Test verisi:** 1× Izgara Köfte = ₺280

**Beklenen sonuç:**

- Ödeme sonrası: "Ödeme tamam. Tüm fişler servis edilince adisyon kapanır."
- Servis edilince adisyon kendiliğinden kapanır.

#### KAS-03 — Parçalı ödeme

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** ₺2.000 toplamlı adisyon (4× Izgara Köfte, 2× Çoban Salata, 4× Kutu Kola, 2× Baklava, 4× Çay).

**Adımlar:**

1. ₺1.000 Kart alın.
2. ₺600 Nakit, ardından ₺400 Yemek kartı alın.

**Test verisi:** 1.000 + 600 + 400

**Beklenen sonuç:**

- Kalan sırasıyla ₺1.000, ₺400, ₺0. Üç ödeme ayrı satırlarda görünür.

#### KAS-04 — Kalandan fazla ödeme

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** Kalan ₺280.

**Adımlar:**

1. Tutara 300 yazın.
2. 0 yazın.

**Test verisi:** ₺300 / ₺0

**Beklenen sonuç:**

- "Kalan tutarı aşıyor."; iki durumda da ödeme düğmesi etkin olmaz. Para üstü hesaplayan alan yoktur.

#### KAS-05 — Yanlış ödemeyi iptal etme

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** Toplam ₺900, ₺500 Kart ödenmiş; adisyon açık.

**Adımlar:**

1. Ödeme satırındaki çöp kutusuna basın.
2. ₺500 Nakit olarak yeniden alın.

**Test verisi:** ₺500

**Beklenen sonuç:**

- Kalan ₺400 → ₺900 → ₺400. İşlem Son etkinlik'te görünür.
- Kapanmış adisyonda ödeme iptali yapılamaz.

#### KAS-06 — İndirim ve farklı KDV oranları

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Adisyon: 1× Adana Kebap (%10), 1× Hatıra Fincanı (%20); ödeme yok.

**Adımlar:**

1. KDV'yi not edin.
2. **İndirim** → ₺54, gerekçe → **Uygula**.

**Test verisi:** ₺320 + ₺220 = ₺540; indirim ₺54

**Beklenen sonuç:**

- Önce: toplam ₺540, KDV 29,09 + 36,67 = **₺65,76**.
- Sonra: toplam **₺486**. İndirim oranlara ₺32 / ₺22 dağılır; KDV 288'den 26,18 + 198'den 33,00 = **₺59,18**.

#### KAS-07 — İndirim sınırları

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Ara toplam ₺900; ₺800 ödenmiş.

**Adımlar:**

1. ₺1.000 indirim deneyin.
2. ₺150 indirim deneyin.
3. ₺100 indirim uygulayın.

**Test verisi:** ₺1.000 / ₺150 / ₺100

**Beklenen sonuç:**

- ₺1.000: Uygula etkin değil (ara toplamı aşar).
- ₺150: toplam ₺750 < ₺800; "Toplam, alınan ödemenin altına düşüyor. Önce ödemeyi iptal edin."
- ₺100: toplam ₺800, kalan ₺0.

#### KAS-08 — Ödemesi alınmış fişin iptali

**Öncelik:** Yüksek · **Rol:** Kasiyer

**Ön koşul:** ₺320 (Adana) ve ₺160 (Baklava) iki fiş; ₺400 ödenmiş; fişler servis edilmemiş.

**Adımlar:**

1. Baklava fişini iptal etmeyi deneyin.
2. Ödemeyi iptal edip yeniden deneyin.

**Test verisi:** 480 − 160 = 320 < 400

**Beklenen sonuç:**

- Önce "Toplam, alınan ödemenin altına düşüyor…" ile reddedilir.
- Ödeme iptal edilince fiş iptal olur; toplam ₺320.

#### KAS-09 — Paket siparişin kapanması

**Öncelik:** Orta · **Rol:** Kasiyer

**Ön koşul:** SIP-05 paket siparişi açık.

**Adımlar:**

1. ₺760 Havale/EFT alın; fişi servis edildi yapın.

**Test verisi:** ₺760

**Beklenen sonuç:**

- Adisyon kapanır, "Paket ve kurye" kartından düşer.

#### KAS-10 — İş günü sınırı (05:00)

**Öncelik:** Orta · **Rol:** Kasiyer

**Ön koşul:** Gece koşulabilir veya **Ayarlar** → **Saatler**'de gün başlangıcı geçici olarak değiştirilir.

**Adımlar:**

1. Saat 01:00'de bir adisyon açıp kapatın; satış raporunda gününe bakın.
2. 05:00 sonrasında yeni adisyon açın.

**Test verisi:** Gün başlangıcı 05:00

**Beklenen sonuç:**

- 01:00'deki satış bir **önceki** iş gününe yazılır.
- 05:00 sonrası adisyon ve fiş numaraları 1'den başlar.

### Rezervasyon (REZ)

#### REZ-01 — Rezervasyon oluşturma ve onay

**Öncelik:** Yüksek · **Rol:** Garson

**Adımlar:**

1. **Rezervasyon** → **Rezervasyon ekle**; Durum: Onay bekliyor.
2. **Onayla**.

**Test verisi:** "Derya T.", 0555 000 00 01, 4 kişi, yarın 19:30, 120 dk, T3

**Beklenen sonuç:**

- Çizelgede T3 satırında 19:30–21:30 arası görünür.
- Durum "Onay bekliyor"dan "Onaylı"ya geçer.

#### REZ-02 — Aynı masada çakışma

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** REZ-01 kaydı var.

**Adımlar:**

1. T3 için yarın 21:00 rezervasyonu ekleyin.
2. T3 için 21:30 ekleyin.

**Test verisi:** 19:30–21:30 dolu

**Beklenen sonuç:**

- 21:00 reddedilir: "Bu masa için aynı saatte başka rezervasyon var."
- 21:30 (bitişik) kabul edilir.

#### REZ-03 — Gelen misafiri oturtma ve kapanış

**Öncelik:** Yüksek · **Rol:** Garson, Kasiyer

**Ön koşul:** T1 için şimdiye onaylı rezervasyon.

**Adımlar:**

1. **Oturt**; sipariş girin, servis edin.
2. Kasiyer ödemeyi alsın.

**Test verisi:** 1× Tavuk Şiş = ₺240

**Beklenen sonuç:**

- T1'de rezervasyonla bağlı adisyon açılır.
- Adisyon kapanınca rezervasyon "Tamamlandı" olur.

#### REZ-04 — Gelmedi ve geri alma

**Öncelik:** Orta · **Rol:** Garson

**Ön koşul:** Onaylı rezervasyon.

**Adımlar:**

1. **Gelmedi** → **Geri al** → **İptal et**.

**Beklenen sonuç:**

- Durumlar: Gelmedi → Onaylı → İptal. İptal edilen aralığa yeni rezervasyon girilebilir.

#### REZ-05 — Masasız rezervasyon uyarısı

**Öncelik:** Orta · **Rol:** Garson

**Adımlar:**

1. Masa seçmeden bugüne rezervasyon girin; zile bakın.
2. **Oturt** ile masa seçin.

**Test verisi:** 2 kişi, 1 saat sonra

**Beklenen sonuç:**

- "… rezervasyonuna masa atanmadı." bildirimi çıkar; oturtunca kalkar.

#### REZ-06 — Geçmiş tarihe rezervasyon

**Öncelik:** Düşük · **Rol:** Garson

**Adımlar:**

1. Dünün tarihiyle rezervasyon girmeyi deneyin.

**Test verisi:** Dün 19:00

**Beklenen sonuç:**

- Kodda engel görülmedi (Ş-14). Gerçek sonucu not edin; beklenen iş kuralına siz karar verin.

### Misafir defteri (MSF)

#### MSF-01 — Telefonla misafir eşleşmesi

**Öncelik:** Orta · **Rol:** Kasiyer

**Adımlar:**

1. **Misafirler** → **Misafir ekle**: Derya T., 0555 000 00 01, alerji "Fıstık".
2. Aynı telefonla ikinci misafir ekleyin.
3. Aynı telefonla rezervasyon girin.

**Test verisi:** 0555 000 00 01

**Beklenen sonuç:**

- İkinci kayıt: "Bu telefonla kayıtlı bir misafir var."
- Rezervasyon mevcut misafire bağlanır.

#### MSF-02 — Ziyaret ve harcama toplamı

**Öncelik:** Orta · **Rol:** Kasiyer

**Ön koşul:** MSF-01 misafirinin rezervasyonu T1'de; önceki ziyareti yok.

**Adımlar:**

1. Oturtun, 2× Tavuk Şiş ve 2× Su satıp kapatın.
2. Misafir kartını açın.

**Test verisi:** 2×240 + 2×20 = ₺520

**Beklenen sonuç:**

- Ziyaret 1, toplam harcama ₺520; "Yeni" grubundan çıkar. (Müdavim için 5 ziyaret gerekir.)

#### MSF-03 — KVKK veri silme

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** MSF-02 tamamlandı.

**Adımlar:**

1. Kasiyer hesabında silme düğmesini arayın.
2. Müdür **Verilerini sil (KVKK)** → onaylasın.
3. Eski rezervasyonu, adisyonu ve misafir CSV'sini kontrol edin.

**Beklenen sonuç:**

- Kasiyer silemez.
- Ad, telefon, alerji ve notlar rezervasyon ve adisyondan da silinir; ₺520 satış tutarı raporda kalır.
- Kişi CSV'de yer almaz.

### Personel ve vardiya (PER)

#### PER-01 — Beş garsona haftalık vardiya

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** Gelecek hafta boş.

**Adımlar:**

1. **Personel** → **Vardiya ekle** ile beş garsona Cumartesi 10:00–18:00, 60 dk mola girin.
2. Garson hesabıyla Personel'i açın.

**Test verisi:** 5 × 7 saat, saat ücreti ₺150

**Beklenen sonuç:**

- Kişi başı 7 saat (₺1.050), beş garson 35 saat (**₺5.250**).
- Garson çizelgeyi yalnızca okur, ücretleri görmez.

#### PER-02 — Vardiya çakışması ve geçersiz mola

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** PER-01 yapıldı.

**Adımlar:**

1. Ahmet'e aynı gün 17:00–22:00 ekleyin.
2. 18:00–22:00 ekleyin.
3. Elif'e 1 saatlik vardiyaya 60 dk mola girin.

**Beklenen sonuç:**

- 17:00: "Bu kişinin aynı saatte başka vardiyası var."
- 18:00 (bitişik) kabul edilir.
- "Mola vardiya süresinden kısa olmalı."

#### PER-03 — Gece yarısını aşan vardiya

**Öncelik:** Orta · **Rol:** Müdür

**Adımlar:**

1. Mehmet'e 18:00–02:00, 30 dk mola girin.

**Test verisi:** 8 saat − 0,5

**Beklenen sonuç:**

- "Ertesi gün biter." görünür; 7,5 saat, ₺1.125.

#### PER-04 — Geçen haftayı kopyalama

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** Geçen haftada (görüntülenenden önceki) 5 vardiya; hedef haftada Ahmet'in çakışan 1 vardiyası var.

**Adımlar:**

1. Hedef haftada **Geçen haftayı kopyala**.

**Test verisi:** 5 vardiya

**Beklenen sonuç:**

- "4 vardiya kopyalandı, 1 tanesi atlandı."

#### PER-05 — Ayrılan personelin pasifleşmesi

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** Geçmiş vardiyası olan deneme personeli.

**Adımlar:**

1. Personeli kaldırın.
2. Ona yeni vardiya vermeyi deneyin.

**Beklenen sonuç:**

- Silinmez, pasifleşir; geçmiş saatleri korunur; yeni vardiya verilemez.

### Beş garsonla eşzamanlı çalışma (ESZ)

ESZ-01 ana kabul senaryosudur. STK-01 ve KUR modülünden hemen sonra, o iş gününde başka satış yokken koşun; RAP modülünün sayıları buna dayanır.

#### ESZ-01 — Beş garsonlu tam servis akışı

**Öncelik:** Yüksek · **Rol:** 5 garson, mutfak, kasiyer, müdür

**Ön koşul:** Tüm stoklar 1.5'teki açılış değerinde; bugün satış yok; masalar boş. Her garson ayrı cihaz veya gizli pencerede.

**Adımlar:**

1. Beş garson aynı anda Tablo A'daki kendi masasını oturtur ve siparişini gönderir.
2. Ahmet paket, kasiyer kurye siparişini girer.
3. Mutfak 7 fişi sırayla **Başla** → **Hazır** yapar; garsonlar kendi fişlerini **Servis edildi** yapar.
4. Garsonlar **Hesap iste**'ye basar. Müdür S5'e ₺140 indirim uygular.
5. Kasiyer Tablo A'daki ödemeleri alır.
6. **Stok** → **Malzemeler**'i Tablo B ile karşılaştırın.

**Test verisi:** Tablo A (adisyonlar) ve Tablo B (stok), bu senaryonun altında

**Beklenen sonuç:**

- Oturtma sonrası salon: 25 misafir / 48 koltuk = %52; 7 boş masa.
- 7 adisyon ve 7 fiş, tekrarsız numaralarla; toplam ciro **₺9.790** (ara toplam ₺9.930 − indirim ₺140), KDV **₺890,01**.
- Kapanan adisyonların toplamları Tablo A, kalan stoklar Tablo B ile birebir aynıdır.
- Yalnızca Dana kıyma par altına iner: "Dana kıyma azaldı."
- Adisyonda garson olarak kendi siparişini açan kişi görünür.

**Tablo A — adisyonlar**

| Masa | Açan | Kişi | Sipariş | Ara toplam | İndirim | Toplam | KDV | Ödeme |
|---|---|---|---|---|---|---|---|---|
| S1 | Ahmet | 4 | 2× Mercimek Çorbası, 2× Adana Kebap, 2× Ayran | ₺900 | — | ₺900 | ₺81,82 | Nakit ₺900 |
| S3 | Elif | 4 | 4× Izgara Köfte, 2× Çoban Salata, 4× Kutu Kola, 2× Baklava, 4× Çay | ₺2.000 | — | ₺2.000 | ₺181,82 | Kart ₺1.000 + Nakit ₺1.000 |
| S5 | Mehmet | 6 | 3× Adana Kebap, 3× Tavuk Şiş, 2× Pilav, 6× Su | ₺1.940 | ₺140 | ₺1.800 | ₺163,64 | Kart ₺1.800 |
| T2 | Zeynep | 3 | 1× Tavuk Şiş, 2× Izgara Köfte, 3× Ayran | ₺920 | — | ₺920 | ₺83,64 | Yemek kartı ₺920 |
| B2 | Burak | 8 | 4× Adana Kebap, 4× Izgara Köfte, 4× Çoban Salata, 8× Çay | ₺3.040 | — | ₺3.040 | ₺276,36 | Kart 4 × ₺760 |
| Paket | Ahmet | — | 2× Adana Kebap, 2× Kutu Kola | ₺760 | — | ₺760 | ₺69,09 | Havale/EFT ₺760 |
| Kurye | Kasiyer | — | 1× Tavuk Şiş, 1× Mercimek Çorbası, 1× Ayran | ₺370 | — | ₺370 | ₺33,64 | Nakit ₺370 |
| **Toplam** |  | **25** |  | **₺9.930** | **₺140** | **₺9.790** | **₺890,01** | Nakit ₺2.270, Kart ₺5.840, Yemek kartı ₺920, Havale ₺760 |

**Tablo B — servis sonrası stok**

| Malzeme | Açılış | Kullanım | Kalan | Par | Durum |
|---|---:|---:|---:|---:|---|
| Dana kıyma | 10 kg | 4 kg | **6 kg** | 7 | **Par altında** |
| Tavuk göğsü | 8 kg | 1 kg | **7 kg** | 3 | Yeterli |
| Pirinç | 10 kg | 0,6 kg | **9,4 kg** | 3 | Yeterli |
| Kırmızı mercimek | 5 kg | 0,24 kg | **4,76 kg** | 2 | Yeterli |
| Domates | 12 kg | 3,3 kg | **8,7 kg** | 4 | Yeterli |
| Mevsim yeşillik | 3 kg | 0,3 kg | **2,7 kg** | 1 | Yeterli |
| Pide ekmeği | 60 adet | 24 adet | **36 adet** | 20 | Yeterli |
| Baklava (dilim) | 40 adet | 8 adet | **32 adet** | 12 | Yeterli |
| Çay (kuru) | 1 kg | 0,06 kg | **0,94 kg** | 0,3 | Yeterli |
| Kola kutu | 48 adet | 6 adet | **42 adet** | 24 | Yeterli |
| Ayran şişe | 48 adet | 6 adet | **42 adet** | 24 | Yeterli |
| Su şişe | 60 adet | 6 adet | **54 adet** | 24 | Yeterli |

#### ESZ-02 — İki garsonun aynı masayı aynı anda açması

**Öncelik:** Yüksek · **Rol:** Ahmet, Elif

**Ön koşul:** S6 boş, iki cihazda da S6 çekmecesi açık.

**Adımlar:**

1. İkisi aynı anda **Masaya oturt**'a bassın.

**Test verisi:** S6

**Beklenen sonuç:**

- Tek adisyon açılır; diğeri "Bu masada açık adisyon var." görür.

#### ESZ-03 — Aynı adisyona iki garsonun sipariş eklemesi

**Öncelik:** Yüksek · **Rol:** Mehmet, Zeynep

**Ön koşul:** S5'te açık boş adisyon.

**Adımlar:**

1. Aynı anda Mehmet 2× Adana, Zeynep 3× Ayran göndersin.

**Test verisi:** ₺640 + ₺120

**Beklenen sonuç:**

- İki ayrı fiş oluşur, hiçbiri kaybolmaz; toplam **₺760**.

#### ESZ-04 — Beş fişin aynı malzemeyi aynı anda düşmesi

**Öncelik:** Yüksek · **Rol:** 2 mutfak, 5 garson

**Ön koşul:** Dana kıyma 10 kg, Domates 12, Pide 60.

**Adımlar:**

1. Beş garson aynı anda 1× Adana göndersin.
2. İki mutfak cihazı fişleri hızla başlatsın.

**Test verisi:** 5 × 0,2 kg

**Beklenen sonuç:**

- Dana kıyma tam **9 kg**, Domates **11,5 kg**, Pide **55**; beş ayrı "Satış" hareketi.

#### ESZ-05 — Aynı fişe iki kişinin "Başla" demesi

**Öncelik:** Yüksek · **Rol:** Mutfak 1, Mutfak 2

**Ön koşul:** Dana kıyma 10; 1× Adana "Yeni".

**Adımlar:**

1. İki cihazda aynı anda **Başla**.

**Test verisi:** 0,2 kg

**Beklenen sonuç:**

- Fiş bir kez ilerler; ikinci istek "Bu durum geçişi yapılamaz." alabilir.
- Stok **9,8 kg** (9,6 değil).

#### ESZ-06 — Aynı hesaba çift ödeme

**Öncelik:** Yüksek · **Rol:** Kasiyer, Müdür

**Ön koşul:** Kalan ₺900, iki cihazda ödeme penceresi açık.

**Adımlar:**

1. İkisi aynı anda ₺900 ödeme alsın.

**Test verisi:** ₺900

**Beklenen sonuç:**

- Yalnızca biri kaydolur; diğeri "Ödeme kalan tutarı aşıyor." veya "Adisyon kapalı." görür. Ödenen ₺900'dür.

#### ESZ-07 — Ödeme sırasında yeni sipariş

**Öncelik:** Orta · **Rol:** Garson, Kasiyer

**Ön koşul:** T2'de servis edilmiş ₺280'lik adisyon.

**Adımlar:**

1. Kasiyer ₺280 alırken garson aynı anda 1× Çay göndersin.

**Test verisi:** ₺280 + ₺25

**Beklenen sonuç:**

- Ya sipariş önce işlenir: toplam ₺305, kalan ₺25, adisyon açık. Ya ödeme önce işlenir: adisyon kapanır, sipariş "Adisyon kapalı." alır. Ödenmemiş çay kapalı adisyonda kalmaz.

#### ESZ-08 — Ürün tükenirken sipariş

**Öncelik:** Orta · **Rol:** Mutfak, 2 garson

**Ön koşul:** Garsonların seçicisinde Baklava ekli, gönderilmemiş.

**Adımlar:**

1. Mutfak Baklava'yı tükendi yapar; garsonlar hemen gönderir.

**Test verisi:** 1× Baklava

**Beklenen sonuç:**

- "Ürün bugün için tükendi."; kısmi fiş oluşmaz.

#### ESZ-09 — Başka garsonun masasında işlem

**Öncelik:** Orta · **Rol:** Burak

**Ön koşul:** S1'i Ahmet açmış.

**Adımlar:**

1. Burak S1'e 1× Su eklesin.

**Test verisi:** ₺20

**Beklenen sonuç:**

- Mevcut davranış: izin verilir. Garson-masa kısıtı yoktur (bkz. eksikler); kabul edilebilir olup olmadığına karar verin.

### Raporlar (RAP)

Sayılar, o gün yalnızca ESZ-01 satışlarının bulunduğunu varsayar. Başka satış varsa testten önceki değerleri not edip **artışı** karşılaştırın.

#### RAP-01 — Gün sonu ciro ve kişi başı

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** ESZ-01 tamamlandı.

**Adımlar:**

1. **Raporlar** → 7 gün; bugünün değerlerine bakın.

**Test verisi:** ESZ-01

**Beklenen sonuç:**

- Ciro **₺9.790**; ağırlanan misafir **25**.
- Kişi başı (salon) ₺8.660 / 25 = **₺346,40** (ekran tam liraya yuvarlayabilir).

#### RAP-02 — Kanal dağılımı

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** ESZ-01 tamamlandı.

**Adımlar:**

1. **Kanal dağılımı** kartına bakın.

**Test verisi:** ESZ-01

**Beklenen sonuç:**

- Salon ₺8.660 (%88,5), Paket ₺760 (%7,8), Kurye ₺370 (%3,8). Yuvarlama farkı olabilir.

#### RAP-03 — Satış CSV'si

**Öncelik:** Yüksek · **Rol:** Müdür

**Ön koşul:** ESZ-01 tamamlandı.

**Adımlar:**

1. Raporlar'da **CSV indir**; dosyayı Excel'de açın.

**Beklenen sonuç:**

- Bugün için 7 satır; sütunlar: İş günü, Adisyon no, Kanal, Durum, Kişi, Kapanış, Ara toplam, İndirim, KDV, Toplam.
- Toplamlar: Ara toplam ₺9.930, İndirim ₺140, KDV ₺890,01, Toplam ₺9.790. Türkçe harfler bozulmaz.
- Açık ve iptal adisyonlar dosyada yoktur.

#### RAP-04 — En çok satanlar

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** İşletme planı (Profesyonel'de kilitlidir).

**Adımlar:**

1. **En çok satanlar**a bakın.

**Test verisi:** ESZ-01

**Beklenen sonuç:**

- Adana Kebap: 11 adet, ₺3.520; Izgara Köfte: 10 adet, ₺2.800.
- Ürün ciroları indirim öncesidir; hepsinin toplamı ₺9.930, ciro ise ₺9.790.

#### RAP-05 — Prime cost

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** İşletme planı. O gün yalnızca iki vardiya var: Ahmet 10:00–18:00 ve mutfak ustası 10:00–18:00, 60'ar dk mola; ikisi de başlamış.

**Adımlar:**

1. **Prime cost** kartına bakın.

**Test verisi:** 7×₺150 + 7×₺250 = ₺2.800

**Beklenen sonuç:**

- Net ciro ₺8.899,99; gıda ₺2.923 (%32,8); işçilik ₺2.800 (%31,5).
- Prime cost ₺5.723 = **%64,3**; %65 hedefinin altında.

#### RAP-06 — Genel Bakış ile raporun tutarlılığı

**Öncelik:** Orta · **Rol:** Müdür

**Ön koşul:** ESZ-01 tamamlandı; ek olarak 2 kişilik, ₺280'lik açık adisyon var.

**Adımlar:**

1. Genel Bakış ve Raporlar'ı yan yana karşılaştırın.
2. Açık adisyonu kapatıp yeniden bakın.

**Test verisi:** Açık: ₺280, 2 kişi

**Beklenen sonuç:**

- Raporlar açık adisyonu saymaz: 25 misafir. Genel Bakış misafir sayısı 27'dir (Ş-10).
- Kapanınca iki ekran da 27 misafir ve ₺10.070 gösterir.

### Abonelik (ABN)

Yalnızca deneme işletmesinde koşun. Platform paneli: http://admin.localhost:8080 (bilgiler kod dalı README'sinde).

#### ABN-01 — İşletmeyi askıya alma ve geri açma

**Öncelik:** Orta · **Rol:** Platform yöneticisi, Sahip

**Ön koşul:** Deneme işletmesi iki pencerede açık.

**Adımlar:**

1. Panelde işletme → **Askıya al** → gerekçe.
2. İşletme ekranını yenileyin; garson ve sahip olarak bakın.
3. **Askıyı kaldır**.

**Test verisi:** Gerekçe: "Test"

**Beklenen sonuç:**

- "Abonelik askıda" ekranı gelir. Sahip fatura bilgisini görür ve CSV indirebilir; garson sahibine yönlendirilir.
- Askı kalkınca veriler eksiksiz döner.

#### ABN-02 — Plan yükseltmenin özellikleri açması

**Öncelik:** Orta · **Rol:** Platform yöneticisi, Sahip

**Ön koşul:** Deneme işletmesi Profesyonel planda.

**Adımlar:**

1. Raporlar'da kilitli kartları görün.
2. Panelde **Plan değiştir** → İşletme; sayfayı yenileyin.

**Beklenen sonuç:**

- Yoğun saatler, Prime cost ve ürün listeleri açılır.

### Hata ve sınır durumları (SNR)

#### SNR-01 — Bağlantı kopması

**Öncelik:** Yüksek · **Rol:** Garson

**Ön koşul:** S1'de sipariş hazır, gönderilmemiş.

**Adımlar:**

1. F12 → Ağ → Çevrimdışı; **Mutfağa gönder**.
2. Çevrimiçi yapıp yeniden gönderin.

**Test verisi:** 1× Izgara Köfte

**Beklenen sonuç:**

- "Sunucuya ulaşılamadı. Bağlantınızı kontrol edin."
- Yeniden gönderince tek fiş oluşur; toplam ₺280.

#### SNR-02 — Çift tıklama

**Öncelik:** Yüksek · **Rol:** Garson, Kasiyer

**Ön koşul:** Ağ hızını "Yavaş 3G" yapın.

**Adımlar:**

1. **Mutfağa gönder**'e hızla iki kez basın.
2. Kısmi ödemede de aynısını yapın.

**Test verisi:** ₺280; ₺100 ödeme

**Beklenen sonuç:**

- Tek fiş ve tek ₺100 ödeme oluşur.

#### SNR-03 — Adet sınırı

**Öncelik:** Orta · **Rol:** Garson

**Adımlar:**

1. Bir ürünün adedini 100'e çıkarın, 101 deneyin.

**Test verisi:** 100× Su

**Beklenen sonuç:**

- 100 kabul edilir (₺2.000); 101 kabul edilmez.

#### SNR-04 — Türkçe karakter ve özel metin

**Öncelik:** Orta · **Rol:** Garson

**Adımlar:**

1. Mutfak notuna "Şğüıöç İ — <b>acısız</b>" yazıp gönderin.
2. Aramada "şiş" ve "ŞİŞ" yazın.

**Beklenen sonuç:**

- Not aynen metin olarak görünür, kalın yazı olmaz.
- Tavuk Şiş iki aramada da bulunmalıdır; farklıysa not edin.

#### SNR-05 — Kapanmış adisyonda işlem

**Öncelik:** Yüksek · **Rol:** Garson, Kasiyer

**Ön koşul:** Adisyon iki cihazda açık.

**Adımlar:**

1. Kasiyer son ödemeyi alıp adisyonu kapatsın.
2. Garson eski ekrandan sipariş eklemeyi denesin.

**Beklenen sonuç:**

- "Adisyon kapalı." döner; kapalı adisyonun toplamı değişmez.

#### SNR-06 — Telefon ve tablet görünümü

**Öncelik:** Orta · **Rol:** Garson

**Ön koşul:** Telefon veya F12 cihaz modu (390 px).

**Adımlar:**

1. Masa açma, sipariş ve hesap isteme akışını yapın.

**Test verisi:** 390 × 844

**Beklenen sonuç:**

- Hızlı eylemler altta görünür; yatay taşma ve ulaşılamayan düğme olmaz.

## 3. Uygulamada eksik / kısmi görünen özellikler

Bunlar hata değil, kodda karşılığı bulunmayan veya yarım kalan beklentilerdir.

| No | Özellik | Durum | Kanıt |
|---|---|---|---|
| E-01 | Garsona masa atama ekranı yok | Sunucu masaya personel atamayı destekliyor, ancak masa formunda alan yok; yalnızca demo verisi atıyor. Bu yüzden "Servis elemanları" kartı sizin işletmenizde boş kalır. | `packages/shared/src/contracts/floor.ts:37`, `apps/web/src/pages/floor/EditDialogs.tsx`, `apps/api/src/cli/seed.ts:187` |
| E-02 | Garson-masa kısıtı ve garson bazlı satış raporu yok | Her garson her masada işlem yapabilir. Beş garsonun satışını karşılaştıran rapor yok. | `apps/api/src/modules/checks/service.ts`, `apps/api/src/modules/reports/service.ts` |
| E-03 | Stok yetersizken uyarı veya engel yok | Sipariş kabul edilir, stok eksiye düşer; ürün kendiliğinden "tükendi" olmaz. | `apps/api/src/modules/orders/service.ts` (insertItems), `apps/api/src/modules/inventory/stock.ts` |
| E-04 | Stok sipariş anında ayrılmıyor | Düşüm mutfak "Başla" dediğinde olur; bekleyen fişlerin ihtiyacı görünmez. | `apps/api/src/modules/orders/service.ts` (setOrderStatus) |
| E-05 | Durum istasyon veya kalem bazında ilerlemiyor | Izgara ve Soğuk aynı fişteyse ayrı ayrı "hazır" diyemez; istasyon yalnızca filtredir. | `apps/web/src/pages/kitchen/index.tsx`, `apps/api/src/modules/orders/service.ts` |
| E-06 | Ödeme yöntemine göre kasa kapanışı yok | Nakit, kart ve yemek kartı toplamını veren gün sonu (Z) raporu, kasa sayımı ve para üstü hesabı yok; CSV'de de ödeme yöntemi bulunmuyor. | `apps/api/src/modules/reports/service.ts`, `apps/api/src/modules/reports/exports.ts` |
| E-07 | Hesap bölme ve masa birleştirme yok | Yalnızca tutar girerek parçalı ödeme var; ürüne göre bölme yok. | `apps/web/src/pages/floor/CheckView.tsx` |
| E-08 | İade ve kapalı adisyonu yeniden açma yok | Ödeme yalnızca adisyon açıkken iptal edilir. Bahşiş ve yüzdeyle indirim alanı da yok. | `apps/api/src/modules/checks/service.ts` |
| E-09 | Yazdırma yok | Mutfak fişi ve adisyon çıktısı için kod bulunmadı. | `apps/web/src`, `apps/api/src` (yazdırma araması sonuçsuz) |
| E-10 | Gönderilmiş fişe ekleme ekranı yok | Sunucuda var; arayüz her eklemede yeni fiş açar. Adisyonun garsonu ve kişi sayısı da ekrandan değiştirilemez. | `apps/api/src/modules/orders/routes.ts:108`, `apps/web/src/pages/floor/CheckView.tsx` |
| E-11 | Eksik teslimat takip edilmiyor | 10 kg yerine 8 kg gelirse sipariş kapanır, kalan 2 kg izlenmez. Parti ve son kullanma tarihi ile çoklu depo da yok. | `apps/api/src/modules/inventory/routes.ts` (receive) |
| E-12 | "Yeni rezervasyon" bildirimi çalışmıyor görünüyor | Ayarlarda anahtarı var, bildirimi üreten kod yok. | `apps/web/src/pages/settings/BusinessForms.tsx:189`, `apps/api/src/modules/activity/alerts.ts:8` |
| E-13 | Çalışma saatleri sipariş ve rezervasyonu sınırlamıyor | Yalnızca saat göstergesinde "açık/kapalı" için kullanılıyor. | `apps/web/src/app/shell/Clock.tsx:30` |
| E-14 | Masa kapasitesi denetlenmiyor | 2 kişilik masaya 5 kişi oturtulabilir veya rezerve edilebilir. | `apps/web/src/pages/floor/TableDrawer.tsx:70` |
| E-15 | SMS ve e-posta gönderilmiyor | Geçici şifre, şifre bağlantısı ve rezervasyon onayı elle iletilir. | `apps/api/src/modules/users/service.ts` |
| E-16 | e-Fatura ve yazarkasa bağlantısı yok | Adisyonda "Mali değeri yoktur." yazar. | `apps/web/src/pages/floor/CheckView.tsx` |

## 4. Kod incelemesinde dikkat çeken şüpheli noktalar

Bunlar yalnızca kod okumasına dayanır ve **çalıştırılarak doğrulanmadı**.

| No | Nokta | Açıklama | Yer |
|---|---|---|---|
| Ş-01 | Tüm kalemleri çıkarılan fiş boş kalabilir | Hazırlık başladıktan sonra son kalem de çıkarılırsa fiş iptal edilmiyor. Boş fiş mutfakta kalabilir ve adisyon iptal edilemeyebilir; servis edilmişse adisyon ₺0 ile kapanabilir. | `apps/api/src/modules/orders/service.ts:242-265` |
| Ş-02 | Taşınan masa gereksiz yere "Temizlenecek" olabilir | Kontrol, servis edilmiş fişe değil herhangi bir fişe bakıyor; iptal edilmiş veya yeni fiş de yeterli. | `apps/api/src/modules/checks/service.ts:271` |
| Ş-03 | İade miktarı güncel reçeteyle hesaplanıyor | Fiş başladıktan sonra reçete değişirse tek kalem iadesi, düşülenden farklı miktar döndürebilir. | `apps/api/src/modules/inventory/stock.ts:57-120` |
| Ş-04 | Servis edilmiş yemek stoğa geri verilebiliyor | Kasiyer servis edilmiş kalemi çıkarırken malzemeyi iade edebilir; stok gerçekte olandan fazla görünür. | `apps/api/src/modules/orders/service.ts:256-257` |
| Ş-05 | İndirim kalıcı olarak küçülebilir | Kalem çıkarılınca indirim yeni ara toplama indirilip kaydediliyor; sonra ürün eklenirse eski indirim dönmüyor. | `apps/api/src/modules/checks/totals.ts:15-34` |
| Ş-06 | Fire, stoğu uyarısız eksiye düşürebilir | 2 kg varken 5 kg fire girilebilir görünüyor. | `apps/api/src/modules/inventory/routes.ts:226-243` |
| Ş-07 | Taslak satın alma doğrudan teslim alınabiliyor | Sipariş verilmeden stok ve maliyet değişebilir. | `apps/api/src/modules/inventory/routes.ts:345` |
| Ş-08 | Kapanan veya servis edilen fişte not ve acil bilgisi değişebiliyor | Adisyon açık oldukça fişin durumuna bakılmıyor. | `apps/api/src/modules/orders/service.ts:168-174` |
| Ş-09 | İptal edilen adisyonun rezervasyonu "Tamamlandı" oluyor | Sipariş vermeden kalkan misafir gelmiş ve tamamlanmış sayılır. | `apps/api/src/modules/checks/service.ts:296` |
| Ş-10 | Genel Bakış ve Raporlar misafiri farklı sayıyor | Genel Bakış açık adisyonları da sayar, Raporlar yalnızca kapananları. Bilinçli olabilir, ekranda açıklanmalı. | `apps/api/src/modules/activity/overview.ts:65-75` |
| Ş-11 | İşçilik iki ekranda farklı çıkabilir | Prime cost, başlamış vardiyayı tam süre ve **bugünkü** ücretle sayar; zam geçmiş günleri de değiştirir. Personel sayfası geçen süreyi sayar. | `apps/api/src/modules/reports/service.ts:113-130`, `apps/web/src/pages/staff/index.tsx:78` |
| Ş-12 | Ürün cirosu toplam ciroyla eşleşmiyor | Ürün listesi indirimi düşmez; toplamı cirodan yüksek çıkar. | `apps/api/src/modules/reports/service.ts:156-185` |
| Ş-13 | Rezervasyonu oturturken dolu masalar da listeleniyor | Seçim sonrası sunucu hatası beklenir; salon planındaki taşıma listesi ise doluları gizler. | `apps/web/src/pages/reservations/ReservationCard.tsx:94-115` |
| Ş-14 | Geçmiş tarihe rezervasyon engellenmiyor | Oluşturma kodunda tarih denetimi görülmedi. | `apps/api/src/modules/reservations/routes.ts:137-154` |
| Ş-15 | Garson "Başla", mutfak "Servis et" diyebiliyor | Fiş ilerletme tüm rollere açık; garson stok düşümünü başlatabilir. Tasarım kararı olabilir. | `packages/shared/src/domain/permissions.ts:16` |
