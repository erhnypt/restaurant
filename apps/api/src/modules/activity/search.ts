import { and, asc, desc, eq, ilike, isNull, or, sql } from 'drizzle-orm';
import { can, formatTRY } from '@sofra/shared';
import { checks, diningTables, guests, menuCategories, products, sections } from '../../db/schema';
import { withTenant } from '../../db/withTenant';
import type { AuthContext, TenantContext } from '../../types';

interface Hit {
  type: 'product' | 'guest' | 'table' | 'check';
  id: string;
  title: string;
  subtitle: string | null;
}

const LIMIT = 5;

export const search = (tenant: TenantContext, auth: AuthContext, q: string): Promise<Hit[]> =>
  withTenant(tenant.id, auth.userId, async (tx) => {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    const out: Hit[] = [];

    if (can(auth.role, 'menu.read')) {
      const rows = await tx
        .select({ id: products.id, name: products.name, price: products.price, category: menuCategories.name })
        .from(products)
        .innerJoin(menuCategories, eq(menuCategories.id, products.categoryId))
        .where(and(eq(products.isActive, true), ilike(products.name, like)))
        .orderBy(asc(products.name))
        .limit(LIMIT);
      for (const r of rows) {
        out.push({ type: 'product', id: r.id, title: r.name, subtitle: `${r.category} · ${formatTRY(r.price)}` });
      }
    }
    if (can(auth.role, 'guests.read')) {
      const digits = q.replace(/\D/g, '').replace(/^0/, '');
      const rows = await tx
        .select({ id: guests.id, name: guests.name, phone: guests.phone })
        .from(guests)
        .where(
          and(
            isNull(guests.anonymizedAt),
            or(ilike(guests.name, like), digits.length >= 4 ? ilike(guests.phone, `%${digits}%`) : undefined),
          ),
        )
        .orderBy(asc(guests.name))
        .limit(LIMIT);
      for (const r of rows) out.push({ type: 'guest', id: r.id, title: r.name, subtitle: r.phone });
    }
    if (can(auth.role, 'floor.read')) {
      const tables = await tx
        .select({ id: diningTables.id, label: diningTables.label, section: sections.name })
        .from(diningTables)
        .innerJoin(sections, eq(sections.id, diningTables.sectionId))
        .where(and(eq(diningTables.isActive, true), ilike(diningTables.label, like)))
        .orderBy(asc(diningTables.label))
        .limit(LIMIT);
      for (const r of tables) out.push({ type: 'table', id: r.id, title: r.label, subtitle: r.section });

      const number = /^#?\d{1,9}$/.test(q) ? Number(q.replace('#', '')) : null;
      const found = await tx
        .select({ id: checks.id, number: checks.number, day: checks.businessDate, name: checks.customerName, total: checks.total })
        .from(checks)
        .where(or(ilike(checks.customerName, like), number === null ? sql`false` : eq(checks.number, number)))
        .orderBy(desc(checks.businessDate), desc(checks.number))
        .limit(LIMIT);
      for (const r of found) {
        out.push({
          type: 'check',
          id: r.id,
          title: r.name ? `Adisyon ${r.number} · ${r.name}` : `Adisyon ${r.number}`,
          subtitle: `${r.day.split('-').reverse().join('.')} · ${formatTRY(r.total)}`,
        });
      }
    }
    return out;
  });
