import { AppError } from './errors';

/** Keyset imleci: sıralama anahtarlarının base64url JSON'u. */
export function encodeCursor(values: (string | number)[]): string {
  return Buffer.from(JSON.stringify(values)).toString('base64url');
}

function decodeCursor(cursor: string | undefined, length: number): (string | number)[] | null {
  if (!cursor) return null;
  try {
    const v: unknown = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (Array.isArray(v) && v.length === length && v.every((x) => typeof x === 'string' || typeof x === 'number')) return v;
  } catch {
    /* aşağıda */
  }
  throw new AppError('VALIDATION_ERROR', { details: [{ path: 'cursor', message: 'Geçersiz imleç.' }] });
}

const UUID = /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i;

/** (created_at, id) imleci; içeriği bozuksa 500 yerine 400/422. */
export function decodeKeyset(cursor: string | undefined): { at: Date; id: string } | null {
  const values = decodeCursor(cursor, 2);
  if (!values) return null;
  const at = new Date(String(values[0]));
  const id = String(values[1]);
  if (Number.isNaN(at.getTime()) || !UUID.test(id)) {
    throw new AppError('VALIDATION_ERROR', { details: [{ path: 'cursor', message: 'Geçersiz imleç.' }] });
  }
  return { at, id };
}

/** `limit + 1` satır çekin; fazlası varsa sonraki sayfa imleci üretilir. */
export function paginate<T>(rows: T[], limit: number, key: (row: T) => (string | number)[]): { data: T[]; nextCursor?: string } {
  if (rows.length <= limit) return { data: rows };
  const data = rows.slice(0, limit);
  return { data, nextCursor: encodeCursor(key(data[data.length - 1]!)) };
}
