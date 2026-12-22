import { api } from '../lib/api';
import { useApiMutation } from '../lib/useApiMutation';
import { queryClient } from '../lib/queryClient';
import { setSessionHint } from './sessionHint';

export function useLogout() {
  return useApiMutation({
    mutationFn: () => api.post('/auth/logout'),
    onSuccess: () => {
      setSessionHint(false);
      // Tam yükleme: bellekte önceki kullanıcının verisi kalmaz.
      queryClient.clear();
      window.location.assign('/giris');
    },
  });
}
