import { z } from 'zod';
import { zDateTime, zEmail, zId, zPassword, zShortText } from './common';
import { permissionSchema, roleSchema } from './enums';
import { tenantSettingsSchema } from './settings';
import { subscriptionSummarySchema } from './subscription';

export const sessionUserSchema = z
  .object({
    id: zId,
    email: z.string(),
    name: z.string(),
    role: roleSchema,
    /** true ise /auth, /me dışındaki uçlar 403 PASSWORD_CHANGE_REQUIRED döner. */
    mustChangePassword: z.boolean(),
    /** Bağlı personel kaydı ("masalarım", varsayılan servis elemanı). */
    staffId: zId.nullable(),
  })
  .meta({ id: 'SessionUser' });

export const loginBody = z.object({
  email: zEmail,
  password: z.string().min(1).max(200),
  deviceName: zShortText.optional(),
});

/** `accessToken`/`refreshToken` yalnızca android istemcide döner; web çerez kullanır. */
export const sessionResponse = z
  .object({
    user: sessionUserSchema,
    expiresIn: z.int(),
    accessToken: z.string().optional(),
    refreshToken: z.string().optional(),
  })
  .meta({ id: 'Session' });

// nullish: gövdesiz istekte Fastify null doğrular.
export const refreshBody = z.object({ refreshToken: z.string().min(20).max(200).optional() }).nullish();
export const logoutBody = refreshBody;

export const changePasswordBody = z.object({ currentPassword: z.string().min(1).max(200), newPassword: zPassword });
export const resetPasswordBody = z.object({ token: z.string().min(20).max(200), password: zPassword });

export const meResponse = z
  .object({
    user: sessionUserSchema,
    permissions: z.array(permissionSchema),
    tenant: z.object({ id: zId, slug: z.string(), name: z.string(), timezone: z.string() }),
    settings: tenantSettingsSchema,
    subscription: subscriptionSummarySchema,
    serverTime: zDateTime,
  })
  .meta({ id: 'Me' });

export type SessionUser = z.infer<typeof sessionUserSchema>;
export type LoginBody = z.input<typeof loginBody>;
export type SessionResponse = z.infer<typeof sessionResponse>;
export type MeResponse = z.infer<typeof meResponse>;
