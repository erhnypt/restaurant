import { z } from 'zod';
import { ERROR_CODES } from '../errors';

export const zId = z.uuid();
/** Sunucudan dönen zaman: ISO-8601 UTC. */
export const zDateTime = z.iso.datetime();
/** İstemciden gelen zaman: ofsetli de olabilir. */
export const zDateTimeInput = z.iso.datetime({ offset: true });
/** Gün: YYYY-MM-DD */
export const zDay = z.iso.date();
export const zMoney = z.int().min(0).max(1_000_000_000_00);
export const zRateBp = z.int().min(0).max(10_000);
export const zQty = z.number().positive().max(1_000_000).multipleOf(0.001);
export const zName = z.string().trim().min(1).max(120);
export const zShortText = z.string().trim().max(200);
export const zNote = z.string().trim().max(500);
export const zPhoneInput = z.string().trim().min(7).max(25).meta({ example: '05321234567' });
export const zEmail = z.string().trim().toLowerCase().pipe(z.email().max(200)).meta({ example: 'kisi@example.com' });
export const zPassword = z.string().min(10).max(200);
export const zSlug = z.string().trim().toLowerCase().min(3).max(30);

export const idParams = z.object({ id: zId });
export const slugParams = z.object({ slug: zSlug });

export const pageQuery = z.object({
  limit: z.coerce.number().int().min(1).max(200).default(50),
  cursor: z.string().max(500).optional(),
});

export const MAX_RANGE_DAYS = 366;
const span = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;
/** from/to dahil gün aralığı denetimi: ters aralık ve sınırsız tarama engellenir. Verilmeyen uç denetlenmez. */
export const withDayRange = <T extends z.ZodType<{ from?: string; to?: string }>>(schema: T): T =>
  schema
    .refine((v) => !v.from || !v.to || v.from <= v.to, { path: ['to'], message: 'Bitiş günü başlangıçtan önce olamaz.' })
    .refine((v) => !v.from || !v.to || span(v.from, v.to) < MAX_RANGE_DAYS, {
      path: ['to'],
      message: `Aralık en çok ${MAX_RANGE_DAYS} gün olabilir.`,
    });
export const dayRangeQuery = withDayRange(z.object({ from: zDay, to: zDay }));

export const listOf = <T extends z.ZodType>(item: T) => z.object({ data: z.array(item) });
export const pageOf = <T extends z.ZodType>(item: T) =>
  z.object({ data: z.array(item), nextCursor: z.string().optional() });

/** 204 yanıtı: `reply.code(204).send(null)` */
export const noContent = z.null();

export const okResponse = z.object({ ok: z.literal(true) });

export const errorResponse = z.object({
  error: z.object({
    code: z.enum(ERROR_CODES as [string, ...string[]]),
    message: z.string(),
    details: z.unknown().optional(),
    requestId: z.string(),
  }),
});
export type ErrorResponse = z.infer<typeof errorResponse>;
