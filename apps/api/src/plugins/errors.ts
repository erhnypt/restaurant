import type { FastifyError, FastifyInstance } from 'fastify';
import { hasZodFastifySchemaValidationErrors, isResponseSerializationError } from 'fastify-type-provider-zod';
import type { ErrorCode } from '@sofra/shared';
import { AppError, pgError } from '../lib/errors';

function fromPg(err: unknown): AppError | null {
  const e = pgError(err) as (ReturnType<typeof pgError> & { detail?: string }) | null;
  if (!e) return null;
  const byConstraint: Record<string, ErrorCode> = {
    users_tenant_email_key: 'EMAIL_TAKEN',
    tenants_slug_key: 'SLUG_TAKEN',
    checks_one_open_per_table: 'TABLE_OCCUPIED',
    reservations_no_overlap: 'RESERVATION_CONFLICT',
    shifts_no_overlap: 'SHIFT_OVERLAP',
    dining_tables_label_key: 'TABLE_LABEL_TAKEN',
    guests_phone_key: 'GUEST_PHONE_TAKEN',
  };
  const named = e.constraint ? byConstraint[e.constraint] : undefined;
  if (named) return new AppError(named);
  switch (e.code) {
    case '23505':
    case '23P01':
      return new AppError('CONFLICT');
    case '23503':
      return new AppError(e.detail?.includes('still referenced') ? 'CONFLICT' : 'INVALID_REFERENCE');
    case '23514':
    case '22003':
    case '22021': // metinde NUL baytı
    case '22P05':
      return new AppError('VALIDATION_ERROR');
    case '40001':
    case '40P01':
      return new AppError('CONFLICT');
    default:
      return null;
  }
}

export function registerErrorHandling(app: FastifyInstance): void {
  app.setErrorHandler((error: FastifyError, req, reply) => {
    let appError: AppError;
    if (error instanceof AppError) {
      appError = error;
    } else if (hasZodFastifySchemaValidationErrors(error)) {
      appError = new AppError('VALIDATION_ERROR', {
        details: error.validation.map((v) => ({
          path: v.instancePath.replace(/^\//, '').replaceAll('/', '.'),
          message: v.message,
        })),
      });
    } else if (!isResponseSerializationError(error) && fromPg(error)) {
      appError = fromPg(error)!;
    } else if (error.statusCode && error.statusCode < 500) {
      // bozuk JSON, desteklenmeyen içerik tipi, büyük gövde...
      appError = new AppError('VALIDATION_ERROR');
      Object.assign(appError, { statusCode: error.statusCode });
    } else {
      // Drizzle hata metni sorgu parametrelerini (telefon, şifre özeti) içerir; loglanmaz.
      const pg = pgError(error);
      if (pg) {
        const { query } = error as { query?: string };
        // 22xxx (veri hatası) mesajı değerin kendisini taşır.
        const message = pg.code.startsWith('22') ? undefined : pg.message;
        const stack = error.stack?.split('\n').filter((l) => /^\s+at /.test(l)).join('\n');
        req.log.error({ pg: { code: pg.code, message, constraint: pg.constraint, query }, stack }, 'veritabanı hatası');
      } else req.log.error({ err: error }, 'istek hatası');
      appError = new AppError('INTERNAL');
    }
    return reply
      .code(appError.statusCode)
      .type('application/json; charset=utf-8')
      .serializer((payload: unknown) => JSON.stringify(payload))
      .send({
        error: {
          code: appError.code,
          message: appError.message,
          ...(appError.details === undefined ? {} : { details: appError.details }),
          requestId: req.id,
        },
      });
  });

  app.setNotFoundHandler((req, reply) =>
    reply.code(404).send({ error: { code: 'NOT_FOUND', message: 'Kayıt bulunamadı.', requestId: req.id } }),
  );
}
