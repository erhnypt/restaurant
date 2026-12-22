/** Demo verisi: tamamen kurgusal ad, menü ve fiyatlar. */
import type { Role, Station } from '@sofra/shared';

export const SUPPLIERS = [
  ['Körfez Balıkçılık', 'Hakan Dalgıç', 1],
  ['Yamaç Et Kooperatifi', 'Sibel Otlak', 2],
  ['Bostan Sebze Hali', 'Cemal Tarla', 1],
  ['Kiler Kuru Gıda', 'Nuray Ambar', 3],
  ['Pınarbaşı İçecek', 'Tolga Şişe', 4],
  ['Mandıra Süt Ürünleri', 'Aysel Yayık', 2],
] as const;

/** [ad, kategori, birim, birim maliyeti (TL), tedarikçi sırası] */
export const INGREDIENTS = [
  ['Levrek fileto', 'Balık', 'kg', 520, 0], ['Karides', 'Balık', 'kg', 640, 0], ['Kalamar', 'Balık', 'kg', 480, 0],
  ['Ahtapot', 'Balık', 'kg', 720, 0], ['Dana antrikot', 'Et', 'kg', 850, 1], ['Kuzu pirzola', 'Et', 'kg', 780, 1],
  ['Dana kıyma', 'Et', 'kg', 540, 1], ['Tavuk but', 'Et', 'kg', 190, 1], ['Domates', 'Sebze', 'kg', 45, 2],
  ['Salatalık', 'Sebze', 'kg', 38, 2], ['Patlıcan', 'Sebze', 'kg', 42, 2], ['Kabak', 'Sebze', 'kg', 35, 2],
  ['Soğan', 'Sebze', 'kg', 22, 2], ['Sarımsak', 'Sebze', 'kg', 160, 2], ['Patates', 'Sebze', 'kg', 28, 2],
  ['Roka', 'Sebze', 'kg', 110, 2], ['Maydanoz', 'Sebze', 'kg', 80, 2], ['Limon', 'Sebze', 'kg', 55, 2],
  ['Enginar', 'Sebze', 'adet', 32, 2], ['Mantar', 'Sebze', 'kg', 130, 2], ['Zeytinyağı', 'Kuru gıda', 'lt', 340, 3],
  ['Un', 'Kuru gıda', 'kg', 24, 3], ['Pirinç', 'Kuru gıda', 'kg', 75, 3], ['Bulgur', 'Kuru gıda', 'kg', 48, 3],
  ['Nohut', 'Kuru gıda', 'kg', 85, 3], ['Tahin', 'Kuru gıda', 'kg', 220, 3], ['Ceviz', 'Kuru gıda', 'kg', 420, 3],
  ['Toz şeker', 'Kuru gıda', 'kg', 42, 3], ['İrmik', 'Kuru gıda', 'kg', 38, 3], ['Bitter çikolata', 'Kuru gıda', 'kg', 390, 3],
  ['Süzme yoğurt', 'Süt ürünü', 'kg', 120, 5], ['Beyaz peynir', 'Süt ürünü', 'kg', 290, 5], ['Tereyağı', 'Süt ürünü', 'kg', 420, 5],
  ['Süt', 'Süt ürünü', 'lt', 42, 5], ['Yumurta', 'Süt ürünü', 'adet', 6, 5], ['Lor peyniri', 'Süt ürünü', 'kg', 150, 5],
  ['Maden suyu', 'İçecek', 'adet', 12, 4], ['Şişe su', 'İçecek', 'adet', 7, 4], ['Kola', 'İçecek', 'adet', 28, 4],
  ['Çay', 'İçecek', 'kg', 310, 4], ['Türk kahvesi', 'İçecek', 'kg', 560, 4], ['Nar ekşisi', 'Kuru gıda', 'lt', 260, 3],
] as const;

export type CourseKind = 'meze' | 'starter' | 'main' | 'dessert' | 'drink';

interface Product {
  name: string;
  price: number;
  station: Station;
  prep: number;
  recipe: [string, number][];
  tags?: string[];
}

export const MENU: { category: string; kind: CourseKind; products: Product[] }[] = [
  {
    category: 'Soğuk Mezeler',
    kind: 'meze',
    products: [
      { name: 'Közlenmiş patlıcan ezmesi', price: 165, station: 'cold', prep: 5, recipe: [['Patlıcan', 0.25], ['Süzme yoğurt', 0.06], ['Zeytinyağı', 0.02], ['Sarımsak', 0.005]], tags: ['vejetaryen'] },
      { name: 'Cevizli lor mezesi', price: 175, station: 'cold', prep: 4, recipe: [['Lor peyniri', 0.12], ['Ceviz', 0.025], ['Zeytinyağı', 0.015]], tags: ['vejetaryen'] },
      { name: 'Nohut ezmesi', price: 155, station: 'cold', prep: 4, recipe: [['Nohut', 0.09], ['Tahin', 0.035], ['Limon', 0.03], ['Zeytinyağı', 0.02]], tags: ['vegan'] },
      { name: 'Zeytinyağlı enginar', price: 210, station: 'cold', prep: 6, recipe: [['Enginar', 1], ['Zeytinyağı', 0.03], ['Limon', 0.04]], tags: ['vegan'] },
      { name: 'Roka ve beyaz peynir salatası', price: 190, station: 'cold', prep: 6, recipe: [['Roka', 0.08], ['Beyaz peynir', 0.07], ['Domates', 0.08], ['Nar ekşisi', 0.015]] },
      { name: 'Çoban salatası', price: 150, station: 'cold', prep: 5, recipe: [['Domates', 0.18], ['Salatalık', 0.12], ['Soğan', 0.04], ['Maydanoz', 0.01], ['Zeytinyağı', 0.02]] },
    ],
  },
  {
    category: 'Ara Sıcaklar',
    kind: 'starter',
    products: [
      { name: 'Güveçte tereyağlı karides', price: 390, station: 'hot', prep: 12, recipe: [['Karides', 0.16], ['Tereyağı', 0.02], ['Sarımsak', 0.008]] },
      { name: 'Kalamar tava', price: 340, station: 'hot', prep: 10, recipe: [['Kalamar', 0.18], ['Un', 0.04], ['Yumurta', 1]] },
      { name: 'Peynirli kabak mücveri', price: 180, station: 'hot', prep: 12, recipe: [['Kabak', 0.2], ['Beyaz peynir', 0.04], ['Un', 0.03], ['Yumurta', 1]], tags: ['vejetaryen'] },
      { name: 'Sac mantarı', price: 195, station: 'hot', prep: 10, recipe: [['Mantar', 0.2], ['Tereyağı', 0.015], ['Soğan', 0.04]], tags: ['vejetaryen'] },
      { name: 'Fırın patates dilimleri', price: 140, station: 'oven', prep: 15, recipe: [['Patates', 0.3], ['Zeytinyağı', 0.02]], tags: ['vegan'] },
    ],
  },
  {
    category: 'Ana Yemekler',
    kind: 'main',
    products: [
      { name: 'Fırında otlu levrek', price: 620, station: 'oven', prep: 22, recipe: [['Levrek fileto', 0.24], ['Zeytinyağı', 0.025], ['Limon', 0.05], ['Patates', 0.15]] },
      { name: 'Ahtapot ızgara', price: 760, station: 'grill', prep: 18, recipe: [['Ahtapot', 0.22], ['Zeytinyağı', 0.02], ['Patates', 0.12]] },
      { name: 'Közde antrikot', price: 890, station: 'grill', prep: 20, recipe: [['Dana antrikot', 0.25], ['Tereyağı', 0.02], ['Patates', 0.15]] },
      { name: 'Kuzu pirzola', price: 820, station: 'grill', prep: 18, recipe: [['Kuzu pirzola', 0.24], ['Domates', 0.08], ['Bulgur', 0.07]] },
      { name: 'Meşe közünde köfte', price: 420, station: 'grill', prep: 15, recipe: [['Dana kıyma', 0.2], ['Soğan', 0.04], ['Domates', 0.1], ['Bulgur', 0.06]] },
      { name: 'Kekikli tavuk şiş', price: 340, station: 'grill', prep: 15, recipe: [['Tavuk but', 0.24], ['Pirinç', 0.08], ['Tereyağı', 0.01]] },
      { name: 'Sebzeli bulgur güveci', price: 280, station: 'hot', prep: 18, recipe: [['Bulgur', 0.12], ['Patlıcan', 0.12], ['Kabak', 0.1], ['Domates', 0.12], ['Zeytinyağı', 0.025]], tags: ['vegan'] },
    ],
  },
  {
    category: 'Tatlılar',
    kind: 'dessert',
    products: [
      { name: 'Sıcak irmik helvası', price: 170, station: 'dessert', prep: 8, recipe: [['İrmik', 0.06], ['Süt', 0.12], ['Toz şeker', 0.05], ['Tereyağı', 0.02]] },
      { name: 'Akışkan çikolatalı kek', price: 230, station: 'dessert', prep: 14, recipe: [['Bitter çikolata', 0.07], ['Yumurta', 2], ['Un', 0.02], ['Tereyağı', 0.03]] },
      { name: 'Fırın sütlaç', price: 150, station: 'dessert', prep: 5, recipe: [['Süt', 0.25], ['Pirinç', 0.02], ['Toz şeker', 0.04]] },
      { name: 'Cevizli kabak tatlısı', price: 180, station: 'dessert', prep: 5, recipe: [['Kabak', 0.25], ['Toz şeker', 0.08], ['Tahin', 0.02], ['Ceviz', 0.02]] },
    ],
  },
  {
    category: 'İçecekler',
    kind: 'drink',
    products: [
      { name: 'Ev limonatası', price: 110, station: 'bar', prep: 3, recipe: [['Limon', 0.12], ['Toz şeker', 0.03]] },
      { name: 'Ayran', price: 60, station: 'bar', prep: 2, recipe: [['Süzme yoğurt', 0.1]] },
      { name: 'Maden suyu', price: 55, station: 'bar', prep: 1, recipe: [['Maden suyu', 1]] },
      { name: 'Şişe su', price: 40, station: 'bar', prep: 1, recipe: [['Şişe su', 1]] },
      { name: 'Kola', price: 90, station: 'bar', prep: 1, recipe: [['Kola', 1]] },
      { name: 'Demleme çay', price: 40, station: 'bar', prep: 3, recipe: [['Çay', 0.004]] },
      { name: 'Közde Türk kahvesi', price: 95, station: 'bar', prep: 6, recipe: [['Türk kahvesi', 0.008], ['Toz şeker', 0.005]] },
      { name: 'Nar şerbeti', price: 120, station: 'bar', prep: 3, recipe: [['Nar ekşisi', 0.04], ['Toz şeker', 0.02]] },
    ],
  },
];

/** [ad, departman, unvan, saatlik ücret (TL), renk, vardiya (0 gündüz, 1 akşam)] */
export const STAFF = [
  ['Ece Yıldıran', 'management', 'İşletme müdürü', 260, 'plum', 0],
  ['Kaan Ocakbaşı', 'kitchen', 'Mutfak şefi', 280, 'red', 1],
  ['Merve Tandır', 'kitchen', 'Aşçı', 180, 'amber', 0],
  ['Onur Bıçakçı', 'kitchen', 'Izgara ustası', 200, 'slate', 1],
  ['Gizem Hamur', 'kitchen', 'Soğuk ve tatlı', 160, 'rose', 1],
  ['Yusuf Kazan', 'kitchen', 'Mutfak yardımcısı', 120, 'green', 0],
  ['Selin Akça', 'service', 'Kasa sorumlusu', 150, 'teal', 1],
  ['Burak Servi', 'service', 'Garson', 120, 'blue', 0],
  ['İrem Tepsi', 'service', 'Garson', 120, 'blue', 1],
  ['Mert Masacı', 'service', 'Garson', 120, 'green', 1],
  ['Aslı Fincan', 'bar', 'Barista', 150, 'amber', 0],
  ['Emre Buzlu', 'bar', 'Barmen', 160, 'slate', 1],
] as const;

export const USERS: { role: Role; email: string; name: string; staff: string | null }[] = [
  { role: 'owner', email: 'sahip@demo.test', name: 'Deniz Aksoy', staff: null },
  { role: 'manager', email: 'mudur@demo.test', name: 'Ece Yıldıran', staff: 'Ece Yıldıran' },
  { role: 'cashier', email: 'kasa@demo.test', name: 'Selin Akça', staff: 'Selin Akça' },
  { role: 'waiter', email: 'garson@demo.test', name: 'Burak Servi', staff: 'Burak Servi' },
  { role: 'kitchen', email: 'mutfak@demo.test', name: 'Kaan Ocakbaşı', staff: 'Kaan Ocakbaşı' },
];

export const FIRST_NAMES = ['Ada', 'Barış', 'Ceren', 'Doruk', 'Elif', 'Furkan', 'Gamze', 'Halil', 'Işıl', 'Koray', 'Lale', 'Nehir', 'Ozan', 'Pelin', 'Rüzgar', 'Sude', 'Taylan', 'Umut', 'Yağmur', 'Zehra'];
export const LAST_NAMES = ['Akdeniz', 'Bozkır', 'Çamlıca', 'Dağlı', 'Erguvan', 'Fidan', 'Günebakan', 'Ilgın', 'Kestane', 'Lodos', 'Meltem', 'Poyraz', 'Sarmaşık', 'Turunç', 'Yakamoz'];
