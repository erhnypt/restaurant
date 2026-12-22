import { isRouteErrorResponse, useRouteError } from 'react-router';
import { Button, EmptyState } from '../ui';

export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <EmptyState
      title={notFound ? 'Sayfa bulunamadı' : 'Bir şeyler ters gitti'}
      description={notFound ? 'Adres değişmiş olabilir.' : 'Sayfayı yenilemeyi deneyin.'}
      action={<Button variant="primary" onClick={() => window.location.assign('/')}>Ana sayfaya dön</Button>}
    />
  );
}

export const NotFound = () => <EmptyState title="Sayfa bulunamadı" description="Adres değişmiş olabilir." />;
