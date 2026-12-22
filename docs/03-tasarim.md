# Sofra web arayüzü: yeniden tasarım şartnamesi

Kaynaklar: referans ekran görüntüleri, `apps/web` kodu, `packages/shared` sözleşmeleri ve e2e testleri incelendi. Depoda hiçbir şey değiştirilmedi.

**Değişmeyen sınırlar**
- Referansın kodu, CSS/JS'i, logosu, adı, fotoğrafları ve metinleri alınmaz. `scan/tokens.json` referansın kendi CSS değerlerini içerir; **uygulayıcı ajanlar bu dosyayı ve `scan.js`/`ui.js`'yi açmasın**. Aşağıdaki değerler ekran görüntüsüne bakılarak bizim için seçildi.
- Marka imi (`BrandMark`) bizimkidir, yalnızca renklenir.
- Metin Türkçe, para TRY, avatar baş harftir.
- "BUY THIS TEMPLATE" düğmesi tasarımın parçası değildir.

**Genel ilke:** Yerleşim referansla aynı olacak. Referansta olup bizde verisi bulunmayan öğe uydurulmaz (bkz. §4.12).

---

## 1. Token'lar (`src/styles/index.css`)

Düzen aynı kalır: `:root` = açık, `.dark` = koyu. Hex yalnızca bu dosyada yazılır, lint kuralı sürer.

**Varsayılan tema koyu:**
- `lib/theme.ts` `getTheme()`: saklı değer `light|dark|system` ise onu, yoksa **`dark`** döndürür. Bugün saklanan `system` ayırt edilmiyor; düzeltilecek.
- `index.html`'de `<html class="dark">` olur. CSP satır içi betiğe izin vermediği için betik eklenmez.

### 1.1 Renkler

| Token | Koyu | Açık |
|---|---|---|
| `--bg` | #0b1324 | #e6ebf6 |
| `--surface` (katı: popover, dialog, sticky hücre) | #17233f | #f8f9fd |
| `--surface-2` (iç panel, hover) | rgb(255 255 255 / .07) | rgb(40 56 100 / .07) |
| `--surface-3` (girdi, seçili segment altı) | rgb(255 255 255 / .11) | rgb(255 255 255 / .75) |
| `--line` | rgb(255 255 255 / .10) | rgb(30 44 84 / .12) |
| `--line-strong` (kontrol kenarı) | #7885a8 | #7a849f |
| `--text` | #f3f5fb | #141a2e |
| `--muted` | #b4bdd4 | #525b75 |
| `--primary` (yalnız dolgu) | #f0b3a2 | #f0b3a2 |
| `--primary-hover` | #f6c6b8 | #eba491 |
| `--on-primary` | #2a1512 | #2a1512 |
| `--primary-soft` | rgb(240 179 162 / .16) | rgb(224 130 105 / .18) |
| `--accent-text` (**yeni**, şeftali metin/ikon/kenar) | #f3b9a9 | #9a3d28 |
| `--status-new` (metin) | #ecd193 | #735000 |
| `--status-preparing` (metin) | #f3b9a9 | #9a3d28 |
| `--status-ready` (metin) | #a6dcc6 | #14614a |
| `--status-late` / `--danger` (metin) | #ffa3a3 | #a8262f |
| `--danger-fill` / `--on-danger` | #b3303a / #ffffff | #a8262f / #ffffff |
| `--chart-1..4` | #f0b3a2, #ecd193, #a6dcc6, #aab6d6 | #cf735a, #a97b1e, #37906f, #5b6684 |
| `--chart-context` | #8f9bbd | #5b6684 |
| `--chart-track` (boş çubuk yatağı) | rgb(255 255 255 / .06) | rgb(30 44 84 / .08) |
| `--overlay` | rgb(4 8 18 / .62) | rgb(20 26 46 / .38) |
| `--focus` | #ffffff | #141a2e |

`--status-new` artık sarı (tereyağı), `preparing` şeftali, `ready` nane rengidir.

**Dolu kart ("tile") renkleri, iki temada aynıdır.** Hepsi `linear-gradient(140deg, A, B)`:

| Tile | A → B | Metin | İkincil metin |
|---|---|---|---|
| `butter` | #f5e1b4 → #e3c480 | #2b2110 | #4b3c1f |
| `peach` | #f6cabd → #e8a390 | #2a1512 | #4d2d26 |
| `mint` | #c4ead9 → #97d1b8 | #10261e | #28453a |
| `slate` | #46547c → #34406a | #eef1f9 | #d3daeb |

- `hatched`: 45°, 6px şerit, `--surface-2` ve `--line` renkleri, 1px kesik kenar, metin `--muted`.
- `outline`: zemin `--surface-2`, 1px `--line-strong`.
- Tile içi panel ve çip zemini: `rgb(255 255 255 / .28)`; slate'te `rgb(0 0 0 / .18)`.
- Tile içinde `--focus: #141a2e` yapılır (slate hariç).
- Uygulama: `@utility tile-butter` vb. Her biri `--text`, `--muted`, `--line`, `--surface-2`, `--focus` değişkenlerini yerelde yeniden tanımlar; içindeki bileşenler kendiliğinden uyar.

**Hesaplanan kontrastlar:**

| Çift | Oran |
|---|---|
| Koyu metin / kartın en açık köşesi (#2f3c5e) | 9,99 |
| Koyu muted / aynı köşe | 5,79 |
| Koyu muted / iç panel | 4,95 |
| Koyu danger / iç panel | 4,88 |
| Şeftali üstü metin | 8,3–10,4 |
| Tile ikincil metinleri (butter, peach, mint) | ≥ 5,8 |
| Açık muted / iç panel | 5,15 |
| Açık durum metinleri | 5,5–6,0 |
| Açık grafik çizgileri / kart | ≥ 3,1 |
| Kontrol kenarları (koyu / açık) | 4,2 / 3,45 |

Slate ikincil metni ve `--danger-fill` hesaplanmadı; P-1 ölçer.

**`text-primary` / `border-primary` metin veya anlamlı kenar için kullanılamaz**, açık temada okunmaz. P-1 tüm `src` altında bunları `text-accent-text` / `border-accent-text` yapar (yaklaşık 8 yer). `bg-primary` dolgu olarak kalır.

### 1.2 Zemin
- `body::before`: `position: fixed; inset: 0; z-index: -1`, `--bg` üstüne iki radyal ışıma.
- Koyu: merkez %28 %18, yarıçap 55vw, `rgb(58 88 160 / .45)` → saydam; merkez %88 %70, yarıçap 45vw, `rgb(44 70 135 / .38)` → saydam.
- Açık: aynı konumlar, `rgb(150 172 226 / .45)` ve `rgb(176 190 232 / .40)`.
- Animasyon yok.

### 1.3 Cam yüzey
| Yüzey | Tarif |
|---|---|
| **Kart** (`glass`) koyu | `linear-gradient(150deg, rgb(120 142 200/.26), rgb(60 84 150/.12) 45%, rgb(110 120 170/.14))`, altında `rgb(16 26 52/.55)` |
| **Kart** açık | `linear-gradient(150deg, rgb(255 255 255/.88), rgb(244 247 254/.62))` |
| **Dock / sekme hapı** koyu | `linear-gradient(180deg, rgb(44 70 140/.62), rgb(26 42 88/.62))`, 1px `rgb(255 255 255/.14)` |
| **Sekme hapı** açık | `rgb(255 255 255/.7)`, beyaz kenar |
| **Dock** açık | #343c55 opak, ikon #d5daea |

- Kart kenarı 1px `--line`; buna ek olarak üst ve sol kenarda parlak hat bulunur: koyu `inset 1px 1px 0 rgb(255 255 255/.16)`, açık `inset 0 0 0 1px rgb(255 255 255/.8)`.
- `backdrop-filter: blur(18px)` **yalnızca** dock, yapışkan mobil sekme şeridi ve açılır katmanlarda kullanılır. Kartlarda kullanılmaz (30+ kartta tablet performansı düşer; zemin zaten yumuşak olduğundan fark görünmez).
- Açılır katmanlar (dialog, drawer, menü, popover, ⌘K) katı `--surface` zeminli, 1px `--line` kenarlıdır.
- Overlay: `--overlay` + `blur(10px)`.

### 1.4 Tipografi
- `@fontsource-variable/urbanist` (5.3.1) eklenir; Figtree ve Bricolage paketleri kaldırılır. `--font-sans` ve `--font-display` ikisi de `'Urbanist Variable', ui-sans-serif, system-ui, sans-serif`.
- P-1 `₺ ğ ş ı İ` gliflerini ekranda doğrular. `₺` yoksa yedek fonttan gelmesi kabul edilir; başka paket eklenmez.
- `num` (`tabular-nums`) kalır. Font desteklemiyorsa `Timer`'a `min-width: 5ch` verilir.

| Kullanım | Boyut / satır | Ağırlık |
|---|---|---|
| Sayfa başlığı h1 | 38/39 (mobil 28/29), aralık −.02em | 500 |
| Kart içi dev sayı | 44/48 (mobil 34) | 700 |
| Halka ortası | 38 | 700 |
| Başlık istatistiği | 22/26 (mobil 18) | 700 |
| Tile başlığı | 22/26 | 600 |
| Kart başlığı h2 | 17/22 | 600 |
| Gövde, düğme, sekme | 15/20 | 500; vurgulu 600–700 |
| İkincil | 14/18 | 500 |
| Küçük (çip, eksen, tablo başlığı) | 13/16 | 600 |
| En küçük | 12 | 600 |

Tailwind ölçeği buna göre güncellenir: `text-xs` 12, `text-13` 13, `text-sm` 15, `text-base` 17, `text-xl` 22, `text-2xl` 28, `text-3xl` 38, yeni `text-4xl` 44. `body` 15px olur. Girdiler mobilde 16px kalır (iOS yakınlaştırması).

### 1.5 Köşe, gölge, hareket
- Köşe: `--radius-card` 28 (≤640px 22), `--radius-tile` 22, `--radius-inner` 14, `--radius-control` 14 (girdi), düğme/çip/segment/sekme `rounded-full`, dialog 26, drawer 28.
- Gölge (`--shadow-*`):
  - `card`: koyu `0 18px 40px rgb(3 8 20/.28)`, açık `0 14px 34px rgb(70 90 140/.14)`
  - `pop`: koyu `0 24px 60px rgb(0 0 0/.5)`, açık `0 20px 50px rgb(40 56 100/.22)`
  - `accent` (birincil düğme): `0 8px 20px rgb(232 140 116/.32)`
  - `tile`: `0 8px 20px rgb(3 8 20/.18)`
- Hareket: hover 140ms, segment/sekme geçişi 180ms, drawer 220ms, dialog 180ms; eğri `cubic-bezier(.2,.8,.2,1)`. Sayfa girişinde kart animasyonu yok. `prefers-reduced-motion` kuralı kalır.

---

## 2. Kabuk (`src/app/shell`)

### 2.1 Masaüstü ≥1280px
- Dış kap en çok 1760px, ortalı; sol boşluk 20, sağ 23.
- Grid: 72px dock sütunu + 24px boşluk + içerik. 1440'ta içerik yaklaşık x=115–1417 olur (referansla aynı).
- **Üst satır** (y 22–70, yapışkan değil):
  - Sol: 38px im (köşe 12, şeftali gradyan, `shadow-accent`) + işletme adı 20/600, en çok 200px, üç nokta.
  - Orta: **sekme hapı**; yükseklik 50, iç boşluk 4, 1px kenar. Sekme 42px yüksek, yatay 17px. Etkin sekme şeftali dolgu + `--on-primary`; diğerleri `--text`.
  - Sağ, 10px aralıkla: saat hapı, etkinlik, bildirim, hesap.
- **Dock:** 72px geniş, köşe 36, dikey iç boşluk 12. Düğme 48×48, ikon 20. Başlangıçta üst sınırı 176px; `position: sticky; top: max(24px, calc((100dvh - var(--dock-h))/2))`. Pencere yüksekliği 720'den azsa düğme aralığı 0, düğme 44.
- **Başlık satırı:** üst satırdan 26px sonra; h1 + istatistik daireleri + sağ eylem alanı; altında 24px. Kart aralığı 16.

### 2.2 On ekranın sekmelere yerleşimi
Sekiz sekme: **Genel Bakış, Mutfak, Salon, Rezervasyon, Menü, Stok, Personel, Raporlar.**
- **Misafirler** ayrı sekme değildir. Referansta olduğu gibi Rezervasyon sayfasında kart olarak durur; ayrıca dock'ta simgesi vardır. `/misafirler` yolu, derin bağlantıları ve tam sayfası korunur; bu yolda "Rezervasyon" sekmesi etkin görünür.
- **Ayarlar** dock'tadır.
- İzin süzgeci aynen kalır. Planda olmayan sekmede 12px kilit simgesi + `aria-label="planda yok"` durur.
- `nav aria-label="Ana menü"` ve bağlantı adları **değişmez** (testler buna bağlı).

`nav.ts`'ye `title` alanı eklenir; h1 metinleri: Genel Bakış, Mutfak Panosu, Salon Planı, Rezervasyon ve Misafirler, Menü, Stok ve Tedarik, Ekip ve Vardiya, Satış Raporları, Misafir Defteri, Ayarlar. h1 en çok 230px genişler, böylece iki satıra bölünür; Ayarlar ve Menü tek satırdır.

### 2.3 Dock eylemleri (yukarıdan aşağıya)
| İkon | Etiket | Davranış | İzin |
|---|---|---|---|
| Search | Ara | ⌘K paleti | herkes |
| Plus | Yeni sipariş | `NewOrderDrawer` | `canWrite('orders.create')` |
| CalendarPlus | Yeni rezervasyon | `/rezervasyonlar?yeni=1` | `canWrite('reservations.write')` |
| Hourglass + rozet | Bekleme listesi (n) | `/salon?bekleme=1` | `floor.read` |
| Ban | Tükendi işaretle | **yeni** `SoldOutDialog` | `canWrite('menu.soldout')` |
| ContactRound | Misafirler | `/misafirler` | `guests.read` |
| Upload | Dışa aktar | Menü: "Satışlar (30 gün)", "Misafirler" (mevcut CSV uçları) | `exports.read` |
| — ayraç — | | | |
| Settings | Ayarlar | `/ayarlar`; etkinken daire zemin | herkes |
| Sun/Moon | tema | `ThemeButton` | herkes |

- Rozet `/waitlist` uzunluğudur (`qk.waitlist()`, SSE tazeler): 20px daire, şeftali, sağ üst.
- Her düğmede sağa açılan `Tooltip` ve `aria-label` vardır. Kapsayıcı: `role="toolbar" aria-label="Hızlı eylemler" aria-orientation="vertical"`.
- `SoldOutDialog`: arama kutusu + satışta anahtarlı ürün listesi; `/menu/products/:id/sold-out` ucunu kullanır.
- "Yeni ürün" ve "Yeni misafir" ⌘K'de ve kendi sayfalarında kalır.

### 2.4 Sağ üst
- **Saat hapı** (42px): nokta + `HH:MM` (işletme saat dilimi, 15 sn'de bir). Nokta: `settings.openingHours`'a göre açıkken nane, kapalıyken slate. `title` ve sr-only "Açık"/"Kapalı".
- **Etkinlik** (`Inbox`): `/activity?limit=8` popover'ı, başlık "Son etkinlik".
- **Bildirim:** mevcut `/alerts`. Sayı rozeti yerine 10px şeftali nokta; sayı `aria-label`'da kalır. "Tümünü okundu say" **konmaz** (okundu bilgisi API'de yok).
- **Hesap:** 44px daire, baş harf, 2px kenar; `aria-label="Hesap"` ve menü öğeleri aynen.

### 2.5 Abonelik bandı
Başlık satırının üstünde, içerik genişliğinde 44px hap: acil ise `peach` tile, değilse `glass`. `data-testid` ve `data-status` aynen.

### 2.6 Ara genişlikler ve mobil
- **1024–1279:** marka yalnız im olur, saat hapında yalnız nokta + saat kalır, sekme yatay boşluğu 11px'e iner. Dock solda kalır.
- **<1024:** dock altta yatay hap olur; sekmeler ikinci satıra iner.
- **390px:**
  - Üst satır: im + işletme adı; sağda etkinlik, bildirim, hesap (44px). Saat gizli.
  - Sekme şeridi: 48px, tam genişlik, yatay kaydırma, `position: sticky; top: 0`, bulanık zemin, kenarlarda 16px solma. Etkin sekme görünür alana kaydırılır.
  - İçerik kenar boşluğu 14, alt boşluk 110 + safe-area.
  - Dock: `inset-x-18px`, alt 12px + safe-area, 64px yüksek, köşe 32. Öğeler: Ara, Yeni sipariş, Yeni rezervasyon, **Diğer (…)**, Ayarlar, tema. İzni olmayan öğe düşer.
  - "Diğer" alttan açılan sayfadır: Bekleme listesi, Tükendi işaretle, Misafirler, Dışa aktar, Çıkış yap.
- Eski kenar çubuğu, "Daralt", alt menü, `BOTTOM_PATHS`, `NAV_GROUPS`, `EXTRA_TITLES` ve `sofra.sidebar` anahtarı silinir.

### 2.7 Sayfa başlığı mekanizması
h1'i **her zaman Shell** basar; yükleniyor, hata, yetkisiz ve yükseltme ekranlarında da başlık bulunur. Shell iki boş yuva sunar; sayfalar `src/app/shell/PageHead.tsx` içindeki `PageStats` ve `PageActions` ile `createPortal` yoluyla doldurur (yuva öğeleri context'te state olarak tutulur). Böylece P-1 bittiğinde henüz taşınmamış sayfalar da bozulmadan çalışır.

---

## 3. Ortak bileşenler (`src/ui`)

| Bileşen | Karar |
|---|---|
| **HeadStat** (yeni) `{icon, value, label, badge?, badgeTone?}` | 46px daire (`--surface-2`, 1px kenar, ikon 18) + sağda değer 22/700, yanında çip, altında 14 muted. Öğeler arası 46px; sığmazsa sarar. Sayfa başına en çok 3. Mobilde daire gizli, 2 sütun |
| **Card** | `glass`, köşe 28, iç boşluk 18, `shadow-card`; mobil 22/16 |
| **CardTitle** | min 40px satır; solda h2, sağda `meta` (14 muted) ve daire düğmeler. Yeni prop'lar: `meta`, `to` (↗ daire bağlantı; `aria-label` zorunlu) |
| **CircleButton / CircleLink** (yeni) | 40px görünür daire, 1px kenar, saydam zemin; dokunma alanı `::after` ile 44 |
| **InnerPanel** (yeni) | `--surface-2`, köşe 14, 10–14 iç boşluk; kart altı özet şeridi |
| **Tile** (yeni) `{tone}` | §1.1 renkleri, köşe 22, iç boşluk 14, `shadow-tile` |
| **Button** | hap; md 44, lg 50. `primary`: şeftali gradyan + `shadow-accent`. `secondary`: `--surface-2` + 1px kenar. `ghost`: saydam. `danger`: `--danger-fill`. **Yeni**: `dark` (#241c0e zemin, beyaz metin), `white` (beyaz zemin, #141a2e metin); ikisi de tile içindir |
| **Chip** | kenarlıktan **dolu hap**a geçer: 26px, yatay 10, 13/600. new=butter, preparing=peach, ready=mint, neutral=`--surface-2`, primary=peach. late: `--danger` metin + `--surface-2`; tile üstünde beyaz zemin + #a32d1b metin. İkon ve metin zorunluluğu sürer |
| **FilterChips** (yeni) `{label, value, onValueChange, options:{value,label,count?,dot?,icon?}[]}` | 40px haplar, 8px aralık; seçili şeftali dolu. Sayaç 24px iç daire. `ToggleGroup` (rol `radio`). Mobilde tek satır yatay kaydırma |
| **SegmentedControl** | 42px hap, `--surface-2`, iç 4; seçili: koyu `rgb(255 255 255/.22)`, açık beyaz. Rol `radio` aynen |
| **Tabs** | alt çizgi yerine 48px hap şerit, isteğe bağlı ikon; etkin şeftali. `tab` rolleri aynen |
| **Input / Select / Textarea** | 46px, köşe 14, `--surface-3`, 1px `--line-strong`. **SearchInput** (yeni): hap, 42px, solda ikon |
| **NumberStepper** | tek hap (42px, `--surface-2`): − değer +. Etiketler (`… azalt/artır`) aynen |
| **Switch** | 44×26, açık=mint gradyan + beyaz 22px düğme; kapalı=`--surface-3` + `--line-strong` |
| **ProgressBar** (yeni) `{value, max?, tone, marker?, label}` | 7px, yuvarlak uç, `--chart-track` yatak; `marker` 2×13px dikey çizgi. `role="meter"` |
| **RankRow** (yeni) | sıra no + 44px baş harf karosu (köşe 12) + ad / sağ değer / ProgressBar / alt satır. İlk sıra `InnerPanel` zeminli |
| **Donut** (yeni) | SVG, çap 154, kalınlık 14, yuvarlak uç, yatak `--chart-track`; ortada değer + etiket. Tek değer veya dilimler |
| **BarTrack** (yeni) | tam boy yatak + dolgu sütunu, köşe 12; vurgulu şeftali, diğerleri `rgb(150 164 206/.45)` |
| **Avatar** | baş harf; isteğe bağlı `color` (8 personel rengi, `--avatar-*` token'ları) ve `online` noktası |
| **Table** | başlık 13 muted; satır en az 60px, 1px ayraç, hover `--surface-2` köşe 14; ilk sütun iki satırlı olabilir. 390px kart görünümü kalır |
| **Drawer** | ≥640: ekrandan 12px içeride yüzer panel (`top/right/bottom: 12px`), köşe 28, genişlik 460, `wide` 640. Başlıkta alt çizgi yok; kapat düğmesi 40px daire. Mobil: tam ekran, köşesiz |
| **Dialog** | 560px, köşe 26, iç 22; başlık 20/700, açıklama altta; alt eylemler sağda, çizgisiz. Mobilde alttan açılır |
| **Menu / Popover** | köşe 18, satır 44, vurgulu satır köşe 12 |
| **CommandPalette** | 620px, üstten 108px; giriş 60px + `esc` tuş etiketi; satır 60px: 36px daire ikon, ad, alt satır, sağda ok |
| **Skeleton** | köşe 22, `--surface-2` |
| **StatTile** | yalnız ikincil yerlerde (misafir çekmecesi, platform) kalır: `InnerPanel` görünümü |

Boş durumlar `Card` içinde gösterilir; ikon 56px daire.

**Grafikler (`ChartFrame`):**
- Kart ve başlık düzeni üstteki gibidir. "Tablo" düğmesi 40px daire ikon olur (`aria-label="Tablo görünümü"`, `aria-pressed`).
- Ana seri: 2,5px `--chart-1`, `type="monotone"`; altında .28 → 0 gradyan alan. Karşılaştırma: 2px kesik (5 5) `--chart-context`.
- Izgara: yatay, kesik, `--line`; eksen çizgisi yok; yazı 13 muted.
- Lejant 8px nokta veya kesik çizgi örneğidir. Tooltip katı `--surface`, köşe 14.
- Seri sırası sabittir; her seri ayrıca lejant ve tabloyla ayırt edilir.
- "İki ölçek = iki grafik" kuralının tek istisnası "Saat ve misafir" grafiğidir: eksen gösterilmez, iki değer her sütunun altına yazılır.

**Durum eşlemesi (`features/order-entry/labels.tsx`, P-1 değiştirir):**
- Fiş: yeni=butter, hazırlanıyor=peach, hazır=mint, servis=slate, iptal=late.
- Masa: boş=outline, oturdu=butter, serviste=peach, hesap=**mint**, rezerve=slate, temizlenecek=hatched.
- Rezervasyon: onay bekliyor=butter, onaylı=**mint**, oturdu=**peach**, tamamlandı=slate, gelmedi=hatched, iptal=hatched.
- Meta'ya `tile` alanı eklenir. Renk tek başına anlam taşımaz: her tile'da metin veya ikon + sr-only durum, ayrıca lejant bulunur.

---

## 4. Ekranlar

Genişlikler 1440'taki içerik (≈1302px) içindir. `xl` = 1280.

### 4.1 Genel Bakış `/`
- **HeadStat:** Günlük ciro (çip `▲ %3` / `▼ %40`; artış mint, düşüş peach; "geçen haftaya göre" `title`+sr-only); Misafir ("Hedef 110"); Kişi başı.
- **Üst grid:** sol 753, sağ 533. Sağ kart iki satır boyuncadır.
  - *Canlı servis* (408px yüksek): Ciro/Fiş segmenti, tablo dairesi, ↗ `/raporlar` (`reports.read`). Dev sayı + "bugün · ▲ %3", lejant, alan grafiği. Açık adisyon tutarı dev sayının yanına yazılır: "₺20.830 açık".
  - *Mutfakta* (sağ): `meta` "7 açık · 2 hazır", + (yeni sipariş), ↗ `/mutfak`. **2 sütun tile, en çok 6** (hazır → hazırlanıyor → yeni; mevcut sıralama). Tile 268px: `#no`, süre çipi, … menü; yer adı 22; iç panelde ilk 4 kalem + "+n kalem"; tutar; "Hazır · 6 kalem" çipi; sağ altta 42px daire eylem (yeni: dark/Flame, hazırlanıyor: white/Bell, hazır: white/Check). `aria-label` = `NEXT` etiketi + fiş no.
- **İkinci sıra (sol altında):** *Salon* 313 (Donut: dolu koltuk %; altında Oturdu / Serviste / Hesap / Boş sayıları `/floor`'dan; altta InnerPanel "Hesap bekleyen: S2, S6 · 3 bekleyen") ve *Sırada* 423 (`upcomingReservations` ilk 5: saat | ad, kişi · masa · not, alerji çipi | "Oturt").
- **Alt sıra (üç eşit):**
  - *Bugün çok satanlar:* RankRow ×5, "Menü" düğmesi; kategori `/menu/products`'tan.
  - *Azalan stok:* `/inventory/ingredients?belowPar=true` ilk 5 + `/purchase-orders?status=ordered`. Çubuk, "~1 gün kaldı · tedarikçi", sağda "Yolda" ya da `/stok?sekme=satin-alma`'ya giden "Sipariş".
  - *Son etkinlik:* Avatar + "**Ad** eylem" + zaman + sağda varlık ikonu.
- Kurulum kartı ("İşletmenizi birkaç adımda hazırlayın") en üstte kalır.

### 4.2 Mutfak `/mutfak`
- **HeadStat:** Açık fiş (çip "2 hazır"); Ortalama hazırlık (panodaki fişlerin `readyAt − createdAt` ortalaması; çip "Hedefte"/"Hedefin üstünde"); Geciken ("Hedef 15 dk"; >0 ise peach "Takip et" çipi).
- **Araç satırı:** SearchInput 280 | kanal FilterChips (ikon + sayaç) | istasyon Select | sağda Pano/Liste ve "Yeni sipariş" (primary).
- **Dört sütun**, 14px aralık, her biri `glass` kart: başlıkta 10px ışıklı nokta, ad, sayaç, sağda sütun toplamı (`floor.read` yoksa gizli; iptal kalemler hariç `qty × unitPrice`).
- `xl`'de sütun yüksekliği `calc(100dvh - 272px)`, en az 480; içi kayar, altta 40px solma. 1024–1279: dört dar sütun. 768–1023: 2×2, doğal yükseklik. Mobil: üstte sütun segmenti, tek sütun.
- **Fiş:** Tile. Üst satır: sürükleme tutamacı (md+), `#no` çipi, süre çipi, "Acil" çipi (#141a2e zemin), sağda … menüsü. Sonra 28px ikon karosu + yer adı 20/600. İç panelde kalemler (adet 28px sütun, not `butter` çip, en çok 6 + "+n kalem"; fiş notu iç panelin altında). Alt: garson Avatar'ı + tutar, sağda eylem düğmesi: **Başla** (dark), **Hazır** (white), **Servis et** (white); servis edilende "Servis edildi" çipi.
- Geciken fişte süre çipi beyaz zemin, #a32d1b metin, uyarı ikonu.
- "Bir adım geri" … menüsüne taşınır: Fişi aç, Bir adım geri al, Acil yap/kaldır (`PATCH /orders/:id`, `orders.create`).
- Kayan sütunda kart kırpılmasın diye `DragOverlay` (`dropAnimation={null}`) kullanılır. Overlay kopyasında `data-testid` **olmaz**, `aria-hidden` olur.
- Servis edilen sütununda "Son 5 fiş" kuralı kalır; altta kesik kenarlı "+44 fiş, listede" düğmesi Liste'ye geçirir.
- **TicketDrawer:** başta durum renginde özet Tile (`#no`, süre, durum, yer, tutar, garson); altında "Durum" segmenti (yalnız geçerli tek adımlar etkin), 4 noktalı zaman çizelgesi (aralarda dakika), "Fişteki ürünler" (44px karo, ad, istasyon · birim fiyat, tutar). Acil, not, iptal ve "Adisyonu aç" korunur. Kalem silme eklenmez.

### 4.3 Salon `/salon`
- **HeadStat:** Koltuk doluluğu % (çip "28 misafir"); Boş masa ("n koltuk"); Bekleyen (butter çip "en uzun 12 dk"; sıfırsa çip yok).
- **Grid:** sol 897, sağ 389.
- **Plan kartı:** h2 bölüm adı; meta (`data-testid="floor-summary"`); bölüm segmenti; "Düzenle" düğmesi.
  - Zemin: köşe 20, 1px kenar, 32px aralıklı nokta deseni, içeride 6px kalın çerçeve (`--chart-context`, .55).
  - Masa gövdesi: hücreden 8px içeride, en az 84px; kare köşe 16 veya daire. Birim 48px ve `x,y,w,h` mantığı **değişmez**.
  - **Sandalyeler:** `seats` kadar 14px daire. Yuvarlakta eşit açıyla; karede dört kenara sırayla; dikdörtgende uzun kenarlara eşit. Merkez gövde kenarının 12px dışında. Dolu olan durum rengi, kalan içi boş `--line-strong`. `aria-hidden`, `pointer-events-none`, masaların altında. Plana 28px iç boşluk eklenir.
  - Masa metni: 12px durum ikonu + etiket 17/700; ikinci satır "2/2 · 9 dk"; rezervede saat; boşta "4 kişilik"; temizlikte "Temizlenecek". Hazır fiş varsa sağ üstte 22px mint "n" rozeti (sr-only "n hazır"). Tutar masadan kalkar, çekmecede görünür. Devir hedefini aşan masada süre yanında `AlarmClock` ikonu.
  - Altta lejant (6 durum) ve sağda "90 dk devir süresini aşan".
- **Servis elemanları kartı** (planın altında): `assignedStaffId` ile gruplanan 4'lü InnerPanel; ad, "3 masa · 14 misafir", çubuk, masa çipleri (durum renginde). En az misafiri olana "Sıradaki" mint çipi. Karta basınca o kişinin masaları vurgulanır (`aria-pressed`). Atama yoksa kart gizli.
- **Sağ sütun:**
  - *Bekleme listesi* (primary "Ekle"): 52px kişi kutusu, ad, "12 dk / 15 dk · not", ProgressBar, "Masa seç" ve ✕ (`aria-label="{ad} listeden çıkar"`). Kart boş veya temizlenecek masaya **sürüklenebilir** (`DndContext` sayfaya taşınır; düzenleme modunda kapalı). Düğmeli yol kalır. `?bekleme=1` karta odaklanır.
  - *Birazdan gelecekler:* bugünün rezervasyonları, sıradaki 90 dk; "Rezervasyonlar" düğmesi.
  - *Paket ve kurye:* mevcut kart.
- 390px: plan yatay kaydırılmaz; mevcut `TableList` tile renkleriyle kalır.
- Çekmeceler (`TableDrawer`, `CheckView`): başta durum renginde özet Tile (masa, kişi, süre, toplam/kalan); fiş bölümleri InnerPanel. **Düğme adları, bölge adları ve testid'ler değişmez.**

### 4.4 Rezervasyon `/rezervasyonlar`
- **HeadStat:** Bugünkü misafir (çip "n rezervasyon"); Bu hafta (çip "n misafir"); Gelmeme oranı, 30 gün (çip "n kişi gelmedi"). İkisi `/reservations/stats`'tan; oran = `no_show / (tüm − cancelled)`.
- **Ana kart:** başlık "Bugün" veya gün adı; meta; Çizelge/Liste segmenti; "Rezervasyon ekle" (primary). **Varsayılan görünüm Çizelge** (<768'de Liste).
- **Gün şeridi:** tek InnerPanel, 14 gün, iki uçta ok; seçili gün şeftali hap; gün adı, sayı (20/700), "98 kişi".
- **Çizelge:**
  - Satır 46px; sol sütun 120 (etiket + "4 kişilik"), sticky, katı zemin. Masalar bölüm başlıklarıyla gruplanır (13, büyük harf, muted; `/floor` bölümleri). Üstte "Masasız" bölümü.
  - Blok 34px, köşe 9, tile rengi, iki satır: ad / "4 kişi 19:15" + alerji, not, VIP ikonları (veri varsa).
  - **Şimdi çizgisi:** 2px şeftali + üstte saat hapı; yalnız bugün; açılışta görünüme kaydırılır. Saat sütunu `max(80px, kalan genişlik / saat)`.
  - Boş yere tıklama formu o masa ve 15 dk'ya yuvarlanmış saatle açar (`ReservationForm` yeni prop `initial`). Klavyeyle karşılığı "Rezervasyon ekle"dir.
  - Gelmeyen bloklar hatched ve üstü çizili gösterilir; iptaller gizli.
  - Altta lejant + "Kaydetmek için boş saate basın".
- Gün boşsa: masa varsa çizelgenin üstünde, yoksa kart içinde `Bu gün için rezervasyon yok` **başlığı** (h3) gösterilir (test).
- **Alt sıra:** *Misafirler* 856 (ortak `GuestList`, 8 satır, "Tümünü göster" → `/misafirler`) ve *Önümüzdeki iki hafta* 420 (14 BarTrack, altında "Nereden geldiler": kaynak dağılımı + çubuk).

### 4.5 Misafirler `/misafirler`
Tek kart: SearchInput, FilterChips (Tümü, VIP, Müdavim, Yeni, Alerji), "Misafir ekle". Tablo: Avatar + ad + çipler | Ziyaret | Harcama | Son ziyaret | Alerji. Telefon mobilde ve çekmecede kalır. "Doğum günü" süzgeci konmaz. Süzgeç §5.1'deki API parametresini kullanır.

### 4.6 Menü `/menu`
- **HeadStat:** Satışta ("20 üründen"); Ortalama gıda maliyeti % (`menu.write`; reçeteli ürünler, net fiyata göre); Bugün tükenen (çip ilk ürün adı).
- **Araç satırı:** kategori FilterChips (`productCount`), SearchInput, sağda Ürünler/Kârlılık, "Kategoriler" (secondary), "Yeni ürün" (primary).
- **Kart gridi:** `xl` 4, `lg` 3, `sm` 2 sütun, 16px aralık. Kart: 10px iç boşluklu, 184px görsel alanı (köşe 20). **Fotoğraf yok:** kategoriye göre dört tile renginden birinin düşük doygunlukta gradyanı + 64/600 baş harf.
- Altında "Kategori · 5 dk" ve etiket çipleri; ad 18/600 (buton); açıklama en çok 2 satır; InnerPanel 2×2: Fiyat, Gıda maliyeti % (≤30 mint, ≤36 butter, üstü danger), Marj, 30 gün satış. Yetki yoksa yalnız Fiyat ve Satış.
- Alt satır: "Satışta" + Switch.
- **Anahtar yönü değişir:** açık = satışta. `aria-label="{ürün} satışta"`.
- Tükenende görsel koyulaşır, üstüne −8° eğik "Tükendi" damgası (`--danger-fill`, beyaz kenar); alt metin "Bugün yok". "Tükendi" metni kartta **bir kez** geçer (test).
- 390px: yatay kart (104px görsel solda), InnerPanel 4 sütun.
- Kârlılık: 4 sınıf kartı Tile olur; tablo korunur.

### 4.7 Stok `/stok`
- **HeadStat:** Raftaki stok (`inventory.write`); Par altında; Yoldaki sipariş.
- **Sekmeler korunur** (Malzemeler, Satın alma, Tedarikçiler, Hareketler); `Tabs` hapı araç satırının üstündedir.
- **Malzemeler = referans düzeni:** kategori FilterChips (`aria-label="Kategoriler"`, nokta + sayaç), SearchInput, "Yalnızca par altı" çipi, "Yeni malzeme" (primary). Grid sol 883 / sağ 403.
  - *Stok sayımı* tablosu: kategori noktası + ad + "kategori · tedarikçi" | Eldeki/par (`10 kg` `data-testid` span'inde, ardından `/ 5 kg`; altında ProgressBar, par işareti; <%50 peach, <%100 butter, üstü mint) | Kalan gün (<1 "Bugün biter" danger) | Birim maliyet | Değer | Sayım hapı.
  - **Sayım hapı** (− değer +) stoku doğrudan değiştirmez; üç düğme de `MovementDialog`'u açar, −/+ değeri bir kaydırır. Orta düğmenin adı `{ad} say`. Yan düğmeler `{ad}: bir eksik` ve `{ad}: bir fazla` (test seçicisiyle çakışmaması için). "Düzenle" satır menüsünde.
  - Sağ: *Satın alma* (son 4 kayıt), *Kategoriye göre değer* (dilimli çubuk + liste), *Tedarikçiler* (baş harf karosu, "6 malzeme · ₺", "3 par altında" çipi, "Sipariş"). ↗ ilgili sekmeye gider. Bu özetlerde `po-*` testid'i **kullanılmaz**.
- "Sipariş" düğmesi satın alma çekmecesini tedarikçi seçili açar.

### 4.8 Personel `/personel`
Sekmeler kalkar, **tek sayfa** olur (kullanıcının gönderdiği görüntü).
- **HeadStat:** Şu an vardiyada; Bugünkü işçilik, şu ana dek (çip "cironun %32'si"); Bu haftaki saat.
- **Araç satırı:** departman FilterChips (Herkes, Mutfak peach, Servis butter, Bar mint, Yönetim slate) + "Vardiya ekle" (primary).
- **Üst grid 753/533:**
  - *Şu an vardiyada:* 2 sütun; Avatar, ad, departman noktası + görev, "11:00–22:00", "2 sa 18 dk kaldı", departman renginde ProgressBar. Meta: "11 kişi · ₺/sa".
  - *Saat ve misafir:* 7 BarTrack (seçili gün şeftali) + mint nokta-çizgi; geçmiş düz (`/reports/sales` `covers`), gelecek kesik (`/reservations/stats`). Altında gün, saat, kişi; en altta InnerPanel özeti. Çubuğa basınca özet o güne geçer.
- **Vardiya çizelgesi kartı:** "Vardiya çizelgesi" + hafta aralığı; meta "492 sa · ₺"; oklar, "Bu hafta", "Geçen haftayı kopyala". Başlıkta gün adı, 20/700 sayı, saat; bugün sütunu hafif şeftali. Departman grup satırları; blok departman tile'ı, 46px, köşe 12, "11:00–22:00" + süre. Boş hücrede +.
- **Ekip kartı** (`ul aria-label="Personel"`): SearchInput, "Personel ekle", 4 sütun InnerPanel: Avatar 50 (köşe 14, `online` noktası), ad, görev, departman çipi; altta Ücret / Bu hafta / Hakediş; "Düzenle".
- `staff.read` yoksa yalnız çizelge görünür.
- `?sekme=personel` Ekip kartına kaydırır.
- Vardiya rengi departmandan gelir; personelin `color` alanı artık Avatar rengidir, form etiketi "Avatar rengi" olur. **API değişmez.**
- <1280'de çizelge mevcut "güne göre liste" görünümüdür.

### 4.9 Raporlar `/raporlar`
- **HeadStat:** Ciro (değişim çipi); Misafir; Kişi başı. `PageActions`: 7/30/90 gün segmenti.
- **Grid 1 (863/423):**
  - *Günlük ciro (₺):* meta = `report-range`; "CSV indir"; dev sayı + değişim; sağda üç InnerPanel (En iyi gün, Günlük ortalama, Adisyon); **alan grafiği** + kesik önceki dönem.
  - *Kanal dağılımı:* üç dilimli Donut + satırlar (36px renkli ikon karosu, tutar, çubuk, "%72,8 · −1,2 puan"; fark önceki dönemin `/reports/channels` çağrısından).
- **Grid 2 (753/533):**
  - *Yoğun saatler* (`heatmap`): **satır = gün, sütun = saat**; hücre 34px, köşe 9. Dört kademe, en yükseğe oranla: ≤%15 Sakin (`--surface-2`), ≤%45 Normal (slate), ≤%75 Yoğun (butter), üstü Dolu (peach). Sağda "Günlük ort."; altta en yoğun saat, en sakin gün ve lejant. Birim cirodur, misafir değil. Mobilde kart içinde yatay kayar.
  - *Prime cost* (`prime-cost`): hedef çipi, 38px yüzde, gıda + işçilik cümlesi; günlük üç çizgi (toplam peach, gıda butter, işçilik mint) ve %65 kesik hedef çizgisi. Net cirosu 0 olan gün boş geçilir.
- **Grid 3 (eşit):** *En çok satanlar* ve *En az satanlar*: RankRow ×5 (ciro, adet, kategori, marj %).
- `reports_advanced` yoksa Grid 2–3 yerine yükseltme kartı.

### 4.10 Ayarlar `/ayarlar/:tab`
- h1 altında ikonlu `Tabs` hapı; `/ayarlar/...` yolları aynen.
- **isletme, hedefler, saatler, bildirimler, gorunum, veri** tek sayfadaki iki sütunlu kartlardır; sekmeye basmak yolu değiştirir ve o karta kaydırır (sekme etkin kalır). Sol: İşletme, Servis hedefleri, Görünüm. Sağ: Çalışma saatleri, Bildirimler, Veri.
- **kullanicilar, abonelik, hesap** ayrı görünümdür.
- Kart başlığı: 42px şeftali ikon karosu + ad + açıklama. Satır: 36px ikon karosu, etiket + açıklama, sağda kontrol, 1px ayraç. `Field` etiketi ve hata bağlantısı korunur.
- Her kartın kendi "Kaydet"i vardır; değişiklik yokken pasif.
- Saatler: gün | açık anahtarı | aralıklar; bugün vurgulu; "Bugünü tüm günlere kopyala". Günde 4 aralık ve "Aralık ekle" korunur.
- Görünüm: segment + iki tema önizleme kutusu (CSS ile çizilir). "Demo verisini sıfırla" yoktur.

### 4.11 Yeni sipariş çekmecesi
`NewOrderDrawer` davranışı ve metinleri aynen kalır, yalnız görünüm değişir. Referanstaki üç satırlı dialog yerine ürün seçici korunur (işlevi daha iyi).

### 4.12 Verisi olmayan öğeler
| Referansta | Karar |
|---|---|
| Fotoğraflar | baş harf karosu / Avatar |
| Giriş kapısı, bitkiler, "PASS · KITCHEN" | konmaz (salon krokisi verisi yok) |
| Fişte "Paid" | "Servis edildi" |
| "Mark all read", paylaş, demo sıfırlama | konmaz |
| Doğum günü süzgeci | konmaz |
| Isı haritasında misafir sayısı | ciro |

---

## 5. API değişikliği

**5.1 Tek değişiklik, geriye uyumlu:** `GET /guests` için isteğe bağlı `segment` parametresi.
- `packages/shared/src/contracts/guests.ts`: `guestListQuery`'ye `segment: z.enum(['vip','regular','new','allergy']).optional()`.
- `apps/api/src/modules/guests/routes.ts`: `vip` → `is_vip`; `allergy` → alerji dizisi boş değil; `new` → kapalı adisyonu yok; `regular` → en az 5 kapalı adisyon. Son ikisi `checks` üstünde alt sorgudur; keyset sayfalama değişmez.
- Gerekçe: liste sayfalıdır; istemcide süzmek yalnız yüklenen sayfayı süzer ve yanıltır.
- Bir API testi eklenir; `npm run openapi` ile `docs/openapi.json` güncellenir. Migration yok, Android etkilenmez.

**Diğer her şey mevcut uçlardan karşılanır.** Şema değişikliği yoktur.

---

## 6. Tanıtım, kayıt, giriş, platform
- **Tanıtım:** aynı zemin ve ışıma. Üstte im + "Sofra", ortada hap menü (Fiyatlar, Giriş), sağda tema + "Ücretsiz dene". h1 52/54, 500 (mobil 34). Örnek fişler gerçek Tile bileşeniyle (butter/peach/mint) `glass` kart içinde. Özellikler 3 sütun cam kart, ikon şeftali karoda. Plan kartları cam; ortadaki plan şeftali kenarlı. Metinler kendi metinlerimizdir ve kalır. Dock yok.
- **Kayıt / giriş / şifre:** `AuthLayout` ortalı 440px cam kart, köşe 28; 46px girdiler, tam genişlik primary hap. `AdminLogin` aynı düzeni kullanır. Etiketler değişmez.
- **Askı ekranı:** ortalı cam kart; metin ve başlık aynen.
- **Platform:** kenar çubuğu kalkar. Kiracı kabuğunun sadesi: üstte im + "Sofra Platform", ortada sekme hapı (Özet, İşletmeler, Faturalar, Planlar, Denetim; `nav aria-label="Platform menüsü"` aynen), sağda ad, tema, çıkış. h1 **tek** olur (bugün iki kopya var), metinler aynı. Özet'te ilk 3 değer HeadStat, kalanlar InnerPanel. **Dock yok**; yoğun tablolar tam genişlik kartta.

---

## 7. İş paketleri

### P-1 Temel (önce, tek başına)
**Sahip:** `apps/web/package.json`, `package-lock.json`, `index.html`, `src/styles/**`, `src/ui/**`, `src/app/**`, `src/lib/theme.ts`, `src/features/order-entry/labels.tsx`, `src/pages/{auth,marketing,admin}/**`, `e2e/foundation.spec.ts`, `apps/web/README.md`, `CLAUDE.md` (yalnız "rengi kullanılmaz" ifadesi), `docs/02-mimari-plan.md` §7. Ayrıca bir kerelik `text-primary`/`border-primary` süpürmesi `src/pages/**` ve `src/features/**` içinde.

**İş:** token'lar, font, zemin, §3 bileşenleri, §2 kabuk, `PageHead`, `SoldOutDialog`, §6 yüzeyleri. `docs/02` §7'ye kullanıcı kararı ve yeni token tablosu yazılır.

**Kabul:**
- Taşınmamış sayfalar yeni kabukta açılır, çalışır, okunur.
- Mevcut `ui` dışa aktarımları korunur; prop'lar yalnız eklenir.
- Üç e2e dosyası da geçer.
- 390px'te yatay taşma yok.
- Sekme etiketleri 1280'de tek satıra sığar.
- Mutfak rolü yalnız izinli sekme ve dock öğelerini görür.

### P-2A Servis ekranları (P-1'den sonra, P-2B ile paralel)
**Sahip:** `src/pages/{overview,kitchen,floor,reservations,guests}/**`, `src/features/order-entry/**` (`labels.tsx` hariç), `e2e/service.spec.ts`, §5.1 dosyaları (`contracts/guests.ts`, `modules/guests/routes.ts`, ilgili API testi, `docs/openapi.json`).

**Beklenen test değişikliği:** `service.spec.ts` rezervasyon testinde kayıt sonrası `radio "Liste"` seçilir; sonraki adımlar aynen.

### P-2B İşletme ekranları (paralel)
**Sahip:** `src/pages/{menu,inventory,staff,reports,settings}/**`, `e2e/management.spec.ts`.

**Beklenen test değişiklikleri:**
1. Tükendi: anahtar yönü ters; yenileme sonrası `not.toBeChecked()`.
2. Malzeme ekleme: `getByLabel('Tedarikçi', { exact: false })` çekmece `dialog`'una kapsanır (sağ sütundaki "Tedarikçiler" ile çakışır).
3. Personel: "Vardiya çizelgesi" sekme tıklaması kalkar; `₺1.125` denetimi `list "Personel"` içine kapsanır.
4. Rapor: `.recharts-bar-rectangle` yerine `.recharts-cartesian-grid` kutusunun sağ iç kenarına gelinir; tooltip'te `₺220,00` beklentisi aynen.

Bunların dışında test zayıflatılmaz, atlanmaz veya silinmez.

### Paralel çalışma kuralları
- P-2 paketleri `src/ui`, `src/app`, `src/styles` dosyalarına **dokunmaz**; eksik bileşeni sayfa klasöründe yazar ve raporda bildirir.
- Aynı DB paylaşılabilir (testler kendi işletmesini kurar). Portlar: P-2A `API_PORT=3101 WEB_PORT=5274`, P-2B `API_PORT=3102 WEB_PORT=5275`.
- `overview`, `kitchen` ve `reservations`'tan; `staff`, `reports/format`'tan içe aktarır; ikisi de aynı paket içindedir.

### Tüm paketlerin doğrulaması
1. `npm run typecheck && npm run lint && npm test && npm run build`.
2. `npm run test:e2e` (üç dosya). P-2'ler bitince birleşik ağaçta yeniden.
3. Seed'li `demo` işletmesinde ekran görüntüsü: 1440×900 koyu ve açık, 1024×768, 390×844 koyu ve açık. Kendi ekranları **referans görüntüyle yan yana** bakılarak karşılaştırılır: kart sırası, oranlar, renkler, köşe, boşluk. Farklar düzeltilir; bilinçli kalanlar raporda listelenir.
4. Her sayfada, iki temada:
   - 390px'te `scrollWidth <= clientWidth`.
   - Metin kontrastı ≥4,5 (büyük metin ve kontrol kenarı ≥3); gradyanlarda en kötü uç alınır.
   - Dokunma alanı ≥44px.
   - Tek h1.
   - Klavyeyle sekme, dock, menü, çekmece ve segment dolaşımı; görünür odak.
   - Dock içeriği örtmez, son öğeye kaydırılabilir.
5. Konsol hatası sıfır. Yeni dış istek yok (CSP `font-src 'self'`).
6. Boş işletme, salt okunur abonelik, `starter` planı ve `kitchen`/`waiter` rolleriyle birer tur.

### Riskler
- **Uzun Türkçe adlar:** 1280–1440 arasında tile ve HeadStat taşabilir; seed adlarıyla sınanmalı.
- **Kayan sütunda sürükleme:** `DragOverlay` olmadan kart kırpılır; testid kopyası oluşursa e2e bozulur.
- **Büyük TRY tutarları:** `₺2.047.137` referanstaki rakamlardan uzundur; HeadStat ve dev sayıda kuruş gösterilmez, tam tutar `title`'da verilir. Testlerin beklediği `₺220,00` rapor sayfasında kuruşlu olarak en az bir yerde (InnerPanel "En iyi gün") kalmalıdır.
- **Rezervasyon çizelgesi:** çok masalı işletmede sayfa uzar; bölümler katlanabilir yapılmaz, referans gibi uzun kalır.

---

### Critical Files for Implementation
- /home/user/restaurant/apps/web/src/styles/index.css
- /home/user/restaurant/apps/web/src/app/shell/Shell.tsx
- /home/user/restaurant/apps/web/src/ui/display.tsx
- /home/user/restaurant/apps/web/src/features/order-entry/labels.tsx
- /home/user/restaurant/apps/web/e2e/management.spec.ts

