import { Link } from 'react-router';
import { buttonStyles } from '../../ui';

export const CONTACT_TEXT = 'Hesap için bizimle iletişime geçin.';

export function SignupClosedPage() {
  return (
    <div className="mx-auto max-w-md px-4 py-12">
      <div className="glass rounded-card p-6">
        <h1 className="text-2xl font-bold">Kayıt kapalı</h1>
        <p className="mt-2 text-muted">Yeni işletme hesaplarını biz açıyoruz. {CONTACT_TEXT}</p>
        <Link to="/giris" className={buttonStyles({ variant: 'primary', size: 'lg', className: 'mt-5 w-full' })}>İşletmenize giriş yapın</Link>
      </div>
    </div>
  );
}
