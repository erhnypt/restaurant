/**
 * İlk import olmalı (main.tsx): şemalar kurulmadan önce. CSP `unsafe-eval` içermez; Zod'un JIT denemesi
 * (`new Function`) yakalansa da her sayfada CSP ihlali olarak raporlanır.
 */
import { z } from 'zod';

z.config({ ...z.locales.tr(), jitless: true });
