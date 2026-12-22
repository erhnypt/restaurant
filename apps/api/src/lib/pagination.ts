import { AppError } from './errors';

/** Keyset imleci: sıralama anahtarlarının base64url JSON'u. */
export function encodeCursor(values: (string | number)[]): string {
  return Buffer.from(JSON.stringify(values)).toString('base64url');
}

export function decodeCursor(cursor: string | undefined, length: number): (string | number)[] | null {
  if (!cursor) return null;
  try {
    const v: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (Array.isArray(v) && v.length === length && v.every((x) => typeof x === 'string' || typeof x === 'number')) return v;
  } catch {
    /* aşağıda */
  }
  throw new AppError('VALIDATION_ERROR', { details: [{ path: 'cursor', message: 'Geçersiz imleç.' }] });
}

/** `limit + 1` satır çekin; fazlası varsa sonraki sayfa imleci üretilir. */
export function paginate<T>(rows: T[], limit: number, key: (row: T) => (string | number)[]): { data: T[]; nextCursor?: string } {
  if (rows.length <= limit) return { data: rows };
  const data = rows.slice(0, limit);
  return { data, nextCursor: encodeCursor(key(data[data.length - 1]!)) };
}
