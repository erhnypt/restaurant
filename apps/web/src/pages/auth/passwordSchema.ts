import { zPassword } from '@sofra/shared';
import { z } from 'zod';

export const newPasswordFields = { password: zPassword, confirm: z.string() };
export const passwordsMatch = { path: ['confirm'], message: 'Şifreler aynı değil.' };
