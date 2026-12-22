import { and, count, eq, inArray, ne } from 'drizzle-orm';
import {
  floorLayoutBody, floorResponse, idParams, noContent, sectionCreateBody, sectionListResponse, sectionSchema,
  sectionUpdateBody, tableCreateBody, tableListResponse, tableSchema, tableUpdateBody,
} from '@sofra/shared';
import { checks, diningTables, reservations, sections, tenantSettings } from '../../db/schema';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import { assertWithinPlanLimit } from '../../plugins/subscriptionGate';
import type { App } from '../../types';
import { inTenant, record, type Ctx } from '../checks/context';
import { byLabel, listSections, loadFloor, toSection, toTable } from './service';

const floorChanged = (ctx: Ctx, id: string | null = null) => notify(ctx.tx, ctx.tenant.id, 'floor', id);

async function findTable(ctx: Ctx, id: string) {
  const [row] = await ctx.tx.select().from(diningTables).where(eq(diningTables.id, id)).for('update');
  return found(row);
}

/** Sayım + ekleme yarışını önlemek için tenant_settings kilitlenir. */
async function assertRoomForTable(ctx: Ctx): Promise<void> {
  await ctx.tx.select({ id: tenantSettings.tenantId }).from(tenantSettings).for('update');
  const [row] = await ctx.tx.select({ n: count() }).from(diningTables).where(eq(diningTables.isActive, true));
  assertWithinPlanLimit(ctx.tenant, 'tables', row!.n);
}

async function assertNoOpenCheck(ctx: Ctx, tableId: string): Promise<void> {
  const [open] = await ctx.tx
    .select({ id: checks.id })
    .from(checks)
    .where(and(eq(checks.tableId, tableId), eq(checks.status, 'open')));
  if (open) throw new AppError('TABLE_OCCUPIED');
}

export default async function routes(app: App): Promise<void> {
  const tags = ['floor'];

  app.get(
    '/floor',
    { config: { permission: 'floor.read' }, schema: { operationId: 'getFloor', tags, response: { 200: floorResponse } } },
    (req) => inTenant(req, loadFloor),
  );

  app.put(
    '/floor/layout',
    {
      config: { permission: 'floor.edit' },
      schema: { operationId: 'saveFloorLayout', tags, body: floorLayoutBody, response: { 200: floorResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        // Sabit kilit sırası: eşzamanlı iki kaydetme kilitlenmesin.
        for (const { id, ...geometry } of [...req.body.tables].sort((a, b) => (a.id < b.id ? -1 : 1))) {
          const rows = await ctx.tx.update(diningTables).set(geometry).where(eq(diningTables.id, id)).returning({ id: diningTables.id });
          if (!rows.length) throw new AppError('INVALID_REFERENCE', { details: { tableId: id } });
        }
        await floorChanged(ctx);
        return loadFloor(ctx);
      }),
  );

  app.get(
    '/sections',
    { config: { permission: 'floor.read' }, schema: { operationId: 'listSections', tags, response: { 200: sectionListResponse } } },
    (req) => inTenant(req, async (ctx) => ({ data: await listSections(ctx) })),
  );

  app.post(
    '/sections',
    {
      config: { permission: 'floor.edit' },
      schema: { operationId: 'createSection', tags, body: sectionCreateBody, response: { 201: sectionSchema } },
    },
    async (req, reply) => {
      const section = await inTenant(req, async (ctx) => {
        const [row] = await ctx.tx.insert(sections).values({ tenantId: ctx.tenant.id, ...req.body }).returning();
        await floorChanged(ctx, row!.id);
        return toSection(row!);
      });
      reply.code(201);
      return section;
    },
  );

  app.patch(
    '/sections/:id',
    {
      config: { permission: 'floor.edit' },
      schema: { operationId: 'updateSection', tags, params: idParams, body: sectionUpdateBody, response: { 200: sectionSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const [current] = await ctx.tx.select().from(sections).where(eq(sections.id, req.params.id)).for('update');
        found(current);
        if (!Object.keys(req.body).length) return toSection(current!);
        const [row] = await ctx.tx.update(sections).set(req.body).where(eq(sections.id, req.params.id)).returning();
        await floorChanged(ctx, req.params.id);
        return toSection(row!);
      }),
  );

  app.delete(
    '/sections/:id',
    {
      config: { permission: 'floor.edit' },
      schema: { operationId: 'deleteSection', tags, params: idParams, response: { 204: noContent } },
    },
    async (req, reply) => {
      await inTenant(req, async (ctx) => {
        const { id } = req.params;
        const [current] = await ctx.tx.select().from(sections).where(eq(sections.id, id)).for('update');
        found(current);
        const tables = await ctx.tx.select().from(diningTables).where(eq(diningTables.sectionId, id));
        if (tables.some((t) => t.isActive)) {
          throw new AppError('CONFLICT', { message: 'Masası olan bölüm silinemez.' });
        }
        if (tables.length) {
          // Geçmişi olan pasif masalar başka bölüme taşınır.
          const [other] = await ctx.tx.select().from(sections).where(ne(sections.id, id)).limit(1);
          if (!other) throw new AppError('CONFLICT', { message: 'Geçmişi olan masaların bulunduğu son bölüm silinemez.' });
          await ctx.tx
            .update(diningTables)
            .set({ sectionId: other.id })
            .where(inArray(diningTables.id, tables.map((t) => t.id)));
        }
        await ctx.tx.delete(sections).where(eq(sections.id, id));
        await record(ctx, 'section.deleted', 'section', id, { name: current!.name });
        await floorChanged(ctx, id);
      });
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/tables',
    { config: { permission: 'floor.read' }, schema: { operationId: 'listTables', tags, response: { 200: tableListResponse } } },
    (req) =>
      inTenant(req, async (ctx) => ({
        data: (await ctx.tx.select().from(diningTables).where(eq(diningTables.isActive, true)).orderBy(byLabel)).map(toTable),
      })),
  );

  app.post(
    '/tables',
    {
      config: { permission: 'floor.edit' },
      schema: { operationId: 'createTable', tags, body: tableCreateBody, response: { 201: tableSchema } },
    },
    async (req, reply) => {
      const table = await inTenant(req, async (ctx) => {
        await assertRoomForTable(ctx);
        const [row] = await ctx.tx.insert(diningTables).values({ tenantId: ctx.tenant.id, ...req.body }).returning();
        await floorChanged(ctx, row!.id);
        return toTable(row!);
      });
      reply.code(201);
      return table;
    },
  );

  app.patch(
    '/tables/:id',
    {
      config: { permission: 'floor.edit' },
      schema: { operationId: 'updateTable', tags, params: idParams, body: tableUpdateBody, response: { 200: tableSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await findTable(ctx, req.params.id);
        if (req.body.isActive === false && current.isActive) await assertNoOpenCheck(ctx, current.id);
        if (req.body.isActive && !current.isActive) await assertRoomForTable(ctx);
        if (!Object.keys(req.body).length) return toTable(current);
        const [row] = await ctx.tx.update(diningTables).set(req.body).where(eq(diningTables.id, current.id)).returning();
        await floorChanged(ctx, current.id);
        return toTable(row!);
      }),
  );

  app.delete(
    '/tables/:id',
    {
      config: { permission: 'floor.edit' },
      schema: { operationId: 'deleteTable', tags, params: idParams, response: { 204: noContent } },
    },
    async (req, reply) => {
      await inTenant(req, async (ctx) => {
        const table = await findTable(ctx, req.params.id);
        await assertNoOpenCheck(ctx, table.id);
        const [check] = await ctx.tx.select({ id: checks.id }).from(checks).where(eq(checks.tableId, table.id)).limit(1);
        const [booking] = await ctx.tx
          .select({ id: reservations.id })
          .from(reservations)
          .where(eq(reservations.tableId, table.id))
          .limit(1);
        if (check || booking) {
          await ctx.tx.update(diningTables).set({ isActive: false }).where(eq(diningTables.id, table.id));
        } else {
          await ctx.tx.delete(diningTables).where(eq(diningTables.id, table.id));
        }
        await record(ctx, 'table.deleted', 'table', table.id, { label: table.label });
        await floorChanged(ctx, table.id);
      });
      return reply.code(204).send(null);
    },
  );

  app.post(
    '/tables/:id/clean',
    {
      config: { permission: 'floor.operate' },
      schema: { operationId: 'cleanTable', tags, params: idParams, response: { 200: tableSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const table = await findTable(ctx, req.params.id);
        const [row] = await ctx.tx
          .update(diningTables)
          .set({ needsCleaning: false })
          .where(eq(diningTables.id, table.id))
          .returning();
        await floorChanged(ctx, table.id);
        return toTable(row!);
      }),
  );
}
