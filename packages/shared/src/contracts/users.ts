import { z } from 'zod';
import { listOf, zDateTime, zEmail, zId, zName, zPassword } from './common';
import { roleSchema } from './enums';

export const userSchema = z
  .object({
    id: zId,
    email: z.string(),
    name: z.string(),
    role: roleSchema,
    isActive: z.boolean(),
    mustChangePassword: z.boolean(),
    staffId: zId.nullable(),
    lastLoginAt: zDateTime.nullable(),
    createdAt: zDateTime,
  })
  .meta({ id: 'User' });
export const userListResponse = listOf(userSchema);
/** password verilmezse yanıtta geçici şifre döner (must_change_password). */
export const userCreateBody = z.object({
  email: zEmail,
  name: zName,
  role: roleSchema,
  password: zPassword.optional(),
  staffId: zId.nullable().optional(),
});
export const userCreateResponse = z.object({ user: userSchema, temporaryPassword: z.string().optional() });
export const userUpdateBody = z
  .object({ email: zEmail, name: zName, role: roleSchema, isActive: z.boolean(), staffId: zId.nullable() })
  .partial();
/** Tek kullanımlık şifre belirleme bağlantısı (/sifre-belirle?token=). */
export const resetLinkResponse = z.object({ resetUrl: z.string(), expiresAt: zDateTime });

export type User = z.infer<typeof userSchema>;
export type ResetLink = z.infer<typeof resetLinkResponse>;
