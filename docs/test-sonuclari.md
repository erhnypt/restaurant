# Test sonuçları

Sürüm: `claude/ecstatic-archimedes-2vmado` dalı, `f2735de`. Bilgisayardaki `~/restaurant` kopyası da aynı commit'te.

## Nerede koşuldu

| Ortam | Durum |
|---|---|
| Bulut kopyası (temiz veritabanı) | Koşuldu |
| Bilgisayardaki `sultan` işletmesi, API senaryoları | Onayınızla koşuldu: 105 geçti, 11 kaldı, 4 koşulmadı (bulut kopyasıyla aynı) |
| Bilgisayarda İşletme planlı `deneme-rapor` | Koşuldu: 11 geçti, 3 kaldı (bulut kopyasıyla aynı) |
| Bilgisayarda ekran senaryoları | **Koşulmadı**: otomatik mod engelledi |

## Özet (bulut kopyası)

| Koşum | Sonuç |
|---|---|
| Projenin tip kontrolü, lint, derleme | Temiz |
| Projenin birim ve API testleri | 114 + 22 geçti |
| Projenin tarayıcı testleri | 18 / 18 geçti |
| Senaryolar, API (`tests/senaryo/api.mjs`, Profesyonel plan) | 120 kontrol: 105 geçti, 11 kaldı, 4 koşulmadı |
| Raporlar, API (İşletme planı) | 14 kontrol: 11 geçti, 3 kaldı |
| Senaryolar, ekran (`tests/senaryo/ui.mjs`) | 17 kontrol: 15 geçti, 2 kaldı |

İşletme planlı koşum, Profesyonel planda kilitli olan RAP-04, RAP-05 ve Ş-11'i kapsar. 113 senaryodan yalnızca KAS-10 (05:00 gün sınırı) koşulmadı: sunucu saati değiştirilmeden canlandırılamıyor.

Ana senaryo (ESZ-01, beş garson) tam tuttu: ciro ₺9.790, KDV ₺890,01, 12 malzemenin kalan stoğu beklenen değerlerde. Eşzamanlılık senaryolarında (aynı masa, aynı fiş, çift ödeme, aynı malzeme) hata görülmedi.

## Düzeltilmesi önerilenler

| Kod | Bulgu |
|---|---|
| Ş-01 | Hazırlığa başlanmış fişin son kalemi çıkarılınca fiş "Hazırlanıyor" olarak boş kalıyor. Adisyon iptali "Siparişi olan adisyon iptal edilemez" diye reddediliyor. |
| Ş-11 | Saat ücretine zam, aynı vardiyaların geçmiş işçilik maliyetini değiştiriyor: ₺2.800 → ₺3.850. |
| SNR-01 | Bağlantı yokken "Mutfağa gönder" uyarı vermiyor, düğme dönüp duruyor. Bağlantı gelince sipariş kendiliğinden bir kez gidiyor. |
| Ş-04 | Servis edilmiş kalem çıkarılırken malzemesi stoğa geri verilebiliyor. |
| Ş-06 | 2 kg stok varken 5 kg fire kabul ediliyor, stok -3 oluyor. |
| Ş-09 | Misafir oturtulup adisyon iptal edilince rezervasyon "Tamamlandı" oluyor. |
| REZ-06 (Ş-14) | Dünün tarihine rezervasyon açılabiliyor. |
| Ş-13 | Rezervasyonu oturtma listesinde dolu masalar da seçilebiliyor. |
| SIP-05, SIP-06 | Müşteri adı ve teslimat adresi yalnızca ekranda zorunlu; sunucu boş kabul ediyor. |

## Karar gerektirenler

| Kod | Davranış |
|---|---|
| Ş-02 | Servis edilmiş fişi olmayan adisyon taşınınca eski masa yine "Temizlenecek" oluyor. |
| Ş-05 | İndirim, kalem çıkarılınca küçülüyor ve kalem yeniden eklenince geri gelmiyor (₺100 → ₺20). |
| Ş-07 | Taslak satın alma siparişi, "Sipariş ver" denmeden teslim alınabiliyor. |
| Ş-08 | Servis edilmiş fişte not ve acil bilgisi değiştirilebiliyor. |
| Ş-10 (RAP-06) | Açık adisyon varken Genel Bakış 27, Raporlar 25 misafir gösteriyor. |
| Ş-12 | Ürün ciroları indirim öncesi: toplamları ₺9.930, ciro ₺9.790. |
| Ş-15 | Garson "Başla", mutfak "Servis et" diyebiliyor. |

Ş-03 (reçete değişince yanlış iade) **doğrulanmadı**: iade doğru miktarda yapılıyor.

## Sınırlar

- Senaryoların çoğu API üzerinden koşuldu. Bu senaryolarda düğme adları ve ekran mesajları gözle doğrulanmadı.
- IZL-03'te aramanın ayrılığı denendi; canlı güncellemenin başka işletmeye düşmediği ayrıca denenmedi.
- MTF-03'te 16 dakika beklemek yerine gecikme hedefi geçici olarak 1 dakikaya indirildi.

## Düzeltmeler (testlerden sonra)

"Düzeltilmesi önerilenler" tablosundaki hataların tamamı bu dalda düzeltildi. Yukarıdaki tablolar düzeltme **öncesini** gösterir.

| Kod | Yeni davranış |
|---|---|
| Ş-01 | Kalemi kalmayan fiş iptal edilir. |
| Ş-11 | Her vardiya kendi saat ücretini saklar. Zam yalnızca başlamamış vardiyalara yansır. |
| SNR-01 | Bağlantı yokken "Sunucuya ulaşılamadı" uyarısı çıkar. |
| Ş-04 | Servis edilmiş kalem çıkarılırken stoğa iade sunulmaz; sunucu da reddeder. |
| Ş-06 | Eldeki stoktan fazla fire girilemez. |
| Ş-09 | Adisyon iptal edilince rezervasyon "İptal" olur. |
| REZ-06 | Geçmiş saate (15 dakikadan eski) rezervasyon açılamaz. |
| Ş-13 | Oturtma listesinde yalnızca adisyonsuz masalar görünür. |
| SIP-05, SIP-06 | Sunucu paket ve kurye için müşteri adı (veya kayıtlı misafir), kurye için adres ister. |

Düzeltme sonrası (bulut kopyası): proje testleri 119 + 22 ve tarayıcı testleri 18/18 geçti. Senaryolarda API 112 geçti, 4 kaldı, 4 koşulmadı; İşletme planında 12 geçti, 2 kaldı; ekran 17/17 geçti. Kalanların hepsi "Karar gerektirenler" tablosundaki davranışlar (Ş-05, Ş-08, Ş-10, Ş-15).

Bilinen sınırlar:
- Ş-11: eski vardiyaların o günkü ücreti kayıtlı olmadığından geçişte bugünkü ücret yazılır. Personel sayfasındaki tahmini maliyet hâlâ güncel ücretle hesaplanır.
- Bilgisayardaki çalışan uygulama güncellenmedi.

## Karar maddeleri (onaylanan öneriler uygulandı)

| Kod | Yeni davranış |
|---|---|
| Ş-02 | Taşınan masa yalnızca servis edilmiş fiş varsa "Temizlenecek" olur. |
| Ş-05 | Girilen indirim saklanır (`0003`). Ara toplam küçülünce sınırlanır, büyüyünce geri gelir. |
| Ş-07 | Satın alma, "Sipariş ver" denmeden teslim alınamaz. |
| Ş-08 | Servis edilmiş fişte not ve acil bilgisi değiştirilemez. |
| Ş-10 | Hesap aynı. Etiketler: "Misafir (açık masalar dahil)" ve "Misafir (kapanan adisyonlar)". |
| Ş-12 | Ürün listesinin altında ürün cirosu, indirim ve net gösterilir. |
| Ş-15 | "Başla" ve "Hazır": mutfak, yönetici, sahip. "Servis et": garson, kasa, yönetici, sahip. |

Ş-15 sınırı: içecekleri garson hazırlayan işletmede garson bar fişini başlatamaz.

Son sonuçlar (bulut kopyası): proje testleri 122 + 22 ve tarayıcı testleri 18/18 geçti. Senaryolarda API 116 geçti, 0 kaldı, 4 koşulmadı; İşletme planında 14/14; ekran 17/17. Bu bölümdeki değişiklikler bilgisayardaki uygulamada henüz yok. `test-senaryolari.md` testlerden önceki beklentileri gösterir.
