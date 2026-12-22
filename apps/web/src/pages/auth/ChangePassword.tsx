import { useSession } from '../../app/session';
import { useLogout } from '../../app/useLogout';
import { Button } from '../../ui';
import { AuthLayout } from './AuthLayout';
import { ChangePasswordForm } from './ChangePasswordForm';

export function ChangePasswordPage() {
  const { tenant } = useSession();
  const logout = useLogout();
  return (
    <AuthLayout title="Şifrenizi değiştirin" subtitle="Devam etmeden önce size verilen geçici şifreyi değiştirmeniz gerekiyor." brand={tenant.name}>
      <ChangePasswordForm currentLabel="Geçici şifre" />
      <Button variant="ghost" className="mt-3 w-full" onClick={() => logout.mutate()}>Çıkış yap</Button>
    </AuthLayout>
  );
}
