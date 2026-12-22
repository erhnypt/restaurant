export type Surface = 'marketing' | 'admin' | 'tenant';
export interface HostInfo {
  surface: Surface;
  slug: string | null;
  baseDomain: string;
  trialDays: number;
  publicSignup: boolean;
}

export function parseHost(hostname: string, baseDomain: string): { surface: Surface; slug: string | null } {
  const name = hostname.toLowerCase().replace(/\.$/, '');
  if (name.endsWith(`.${baseDomain}`)) {
    const sub = name.slice(0, -(baseDomain.length + 1));
    if (sub === 'admin') return { surface: 'admin', slug: null };
    if (sub !== 'www' && sub !== 'api' && !sub.includes('.')) return { surface: 'tenant', slug: sub };
  }
  return { surface: 'marketing', slug: null };
}

/** `{slug}.BASE` / `BASE` adresi; mevcut şema ve port korunur. */
export function surfaceUrl(baseDomain: string, sub: string | null, path = '/'): string {
  const { protocol, port } = window.location;
  return `${protocol}//${sub ? `${sub}.` : ''}${baseDomain}${port ? `:${port}` : ''}${path}`;
}
