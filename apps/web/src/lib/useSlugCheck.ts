import { checkSlug, type slugAvailableResponse } from '@sofra/shared';
import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import type { z } from 'zod';
import { api } from './api';
import { qk } from './queryKeys';

type Availability = z.infer<typeof slugAvailableResponse>;
const PROBLEM = { invalid: '3–30 karakter: küçük harf, rakam ve tire.', reserved: 'Bu adres ayrılmış.', taken: 'Bu adres kullanımda.' };

/** İşletme adresi için yazarken uygunluk denetimi (kayıt formu ve platform paneli). */
export function useSlugCheck(slug: string) {
  const [term, setTerm] = useState('');
  useEffect(() => {
    const id = setTimeout(() => setTerm(slug), 300);
    return () => clearTimeout(id);
  }, [slug]);
  const availability = useQuery({
    queryKey: qk.public('slug', term),
    queryFn: ({ signal }) => api.get<Availability>('/public/slug-available', { slug: term }, signal),
    enabled: term.length >= 3 && checkSlug(term) === null,
  });
  const current = slug === term ? availability.data : undefined;
  const localProblem = slug.length >= 3 ? checkSlug(slug) : null;
  const problem = localProblem ?? (current && !current.available ? (current.reason ?? 'taken') : null);
  return { available: !!current?.available, problem: problem ? PROBLEM[problem] : undefined };
}
