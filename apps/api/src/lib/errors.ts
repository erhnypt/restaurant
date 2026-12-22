import { ERRORS, type ErrorCode } from '@sofra/shared';

/** İş kuralı hatası. Örn: `throw new AppError('TABLE_OCCUPIED')` */
export class AppError extends Error {
  readonly code: ErrorCode;
  readonly statusCode: number;
  readonly details?: unknown;

  constructor(code: ErrorCode, opts: { message?: string; details?: unknown } = {}) {
    super(opts.message ?? ERRORS[code][1]);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = ERRORS[code][0];
    this.details = opts.details;
  }
}

/** `const row = found(rows[0]);` — yoksa 404. */
export function found<T>(value: T | null | undefined): T {
  if (value === null || value === undefined) throw new AppError('NOT_FOUND');
  return value;
}

export interface PgError extends Error {
  code: string;
  constraint?: string;
}

/** Drizzle'ın sardığı hatadan pg hatasını çıkarır. */
export function pgError(err: unknown): PgError | null {
  let current: unknown = err;
  for (let i = 0; i < 5 && current instanceof Error; i++) {
    const code = (current as Partial<PgError>).code;
    if (typeof code === 'string' && /^[0-9A-Z]{5}$/.test(code)) return current as PgError;
    current = current.cause;
  }
  return null;
}
