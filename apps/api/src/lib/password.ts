import { hash, verify } from '@node-rs/argon2';

/** argon2id (kütüphane varsayılanı). */
export const hashPassword = (password: string): Promise<string> => hash(password);

let dummy: Promise<string> | null = null;

/** Kullanıcı yoksa da aynı süreyi harcar. */
export async function verifyPassword(passwordHash: string | null | undefined, password: string): Promise<boolean> {
  dummy ??= hash('sofra-dummy-password');
  const ok = await verify(passwordHash ?? (await dummy), password);
  return !!passwordHash && ok;
}
