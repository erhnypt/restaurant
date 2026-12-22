import { z } from 'zod';
import { checkSlug } from '../domain/slug';
import { listOf, zDateTime, zEmail, zName, zPassword, zPhoneInput, zSlug } from './common';
import { planSchema } from './subscription';

export const healthResponse = z.object({ status: z.literal('ok'), time: zDateTime });
export const metaResponse = z.object({
  apiVersion: z.string(),
  minAndroidVersion: z.int(),
  baseDomain: z.string(),
  trialDays: z.int(),
  /** false: kayıt formu gizlenir, POST /public/signup 403 döner. */
  publicSignup: z.boolean(),
});
export const publicPlansResponse = listOf(planSchema);
export const publicTenantResponse = z.object({ slug: z.string(), name: z.string() }).meta({ id: 'PublicTenant' });
export const slugAvailableQuery = z.object({ slug: z.string().trim().toLowerCase().min(1).max(60) });
export const slugAvailableResponse = z.object({
  slug: z.string(),
  available: z.boolean(),
  reason: z.enum(['invalid', 'reserved', 'taken']).optional(),
});
export const signupBody = z.object({
  businessName: zName,
  slug: zSlug.refine((s) => checkSlug(s) === null, 'Bu işletme adresi kullanılamaz.').meta({ example: 'ornek-lokanta' }),
  name: zName,
  email: zEmail,
  phone: zPhoneInput,
  password: zPassword,
  /** Veri işleme sözleşmesi + kullanım koşulları onayı. */
  acceptTerms: z.literal(true),
});
export const signupResponse = z.object({ slug: z.string(), email: z.string(), loginUrl: z.string() });

export type SignupBody = z.input<typeof signupBody>;
export type SignupResponse = z.infer<typeof signupResponse>;
export type MetaResponse = z.infer<typeof metaResponse>;
