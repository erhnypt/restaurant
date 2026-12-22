const DOCS = {
  kvkk: {
    title: 'KVKK aydınlatma metni',
    sections: [
      ['Roller', 'İşletmeniz, misafir ve personel verileri için veri sorumlusudur. Sofra bu verileri işletme adına, veri işleyen olarak işler. Hesap açarken verdiğiniz ad, e-posta ve telefon için veri sorumlusu Sofra’dır.'],
      ['İşlenen veriler', 'Hesap ve iletişim bilgileri, personel ve vardiya kayıtları, misafir adı, telefonu, rezervasyon ve sipariş geçmişi. Alerji bilgisi isteğe bağlıdır ve yalnızca misafirin açık rızasıyla girilmelidir.'],
      ['Amaç ve süre', 'Veriler hizmetin sunulması, faturalama ve güvenlik için işlenir. Erişim kayıtları 90 gün tutulur. Askıya alınan hesabın verisi 90 gün sonra silinmeye aday olur.'],
      ['Haklarınız', 'KVKK 11. maddesindeki haklarınız için hizmet aldığınız işletmeye veya Sofra’ya başvurabilirsiniz. Misafir kaydı talep üzerine anonimleştirilir.'],
    ],
  },
  terms: {
    title: 'Kullanım koşulları ve veri işleme',
    sections: [
      ['Hizmet', 'Sofra aylık abonelikle sunulan bir restoran yönetim yazılımıdır. Yazarkasa/ÖKC veya e-belge sistemi değildir; ekran ve çıktıların mali değeri yoktur.'],
      ['Abonelik', 'Ücret aylıktır ve KDV ayrıca eklenir. Ödeme gecikirse önce uyarı gösterilir, sonra hesap salt okunur olur, sonrasında erişim askıya alınır. Verilerinizi dışa aktarabilirsiniz.'],
      ['Veri işleme', 'Sofra, işletmenin verilerini yalnızca hizmeti sunmak için ve işletmenin talimatıyla işler, üçüncü kişilere satmaz, güvenlik ihlalini gecikmeden bildirir.'],
      ['Sorumluluk', 'Kullanıcı hesaplarının ve yetkilerin yönetimi işletmeye aittir. Misafirlerinizi bilgilendirme yükümlülüğü işletmededir.'],
    ],
  },
} as const;

export function LegalPage({ doc }: { doc: keyof typeof DOCS }) {
  const d = DOCS[doc];
  return (
    <article className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">{d.title}</h1>
      <p className="mt-3 rounded-control border border-line bg-surface-2 p-3 text-13">Taslak metindir; yayına almadan önce hukuk danışmanı onayı gerekir.</p>
      {d.sections.map(([h, p]) => (
        <section key={h} className="mt-6">
          <h2 className="text-base font-bold">{h}</h2>
          <p className="mt-1">{p}</p>
        </section>
      ))}
    </article>
  );
}
