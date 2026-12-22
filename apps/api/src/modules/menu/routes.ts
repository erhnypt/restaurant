import { and, asc, count, eq } from 'drizzle-orm';
import {
  categoryCreateBody, categoryListResponse, categorySchema, categoryUpdateBody, idParams, menuEngineeringQuery,
  menuEngineeringResponse, noContent, productCreateBody, productDetailSchema, productListQuery, productListResponse,
  productSchema, productUpdateBody, recipeUpdateBody, soldOutBody, type MenuCategory,
} from '@sofra/shared';
import { menuCategories, orderItems, products, recipeItems } from '../../db/schema';
import { AppError, found } from '../../lib/errors';
import { notify } from '../../lib/notify';
import type { App } from '../../types';
import { inTenant, invalid, record, settingsOf, today, type Ctx } from '../checks/context';
import { findProduct, foodCostOf, netPrice, productDetail, recipeLines, salesByProduct, toProducts } from './service';

const changed = (ctx: Ctx, id: string) => notify(ctx.tx, ctx.tenant.id, 'menu', id);

async function categories(ctx: Ctx, id?: string): Promise<MenuCategory[]> {
  return ctx.tx
    .select({ id: menuCategories.id, name: menuCategories.name, sort: menuCategories.sort, productCount: count(products.id) })
    .from(menuCategories)
    .leftJoin(products, and(eq(products.categoryId, menuCategories.id), eq(products.isActive, true)))
    .where(id ? eq(menuCategories.id, id) : undefined)
    .groupBy(menuCategories.id)
    .orderBy(asc(menuCategories.sort), asc(menuCategories.name), asc(menuCategories.id));
}

async function lockCategory(ctx: Ctx, id: string) {
  const [row] = await ctx.tx.select().from(menuCategories).where(eq(menuCategories.id, id)).for('update');
  return found(row);
}

export default async function routes(app: App): Promise<void> {
  const tags = ['menu'];

  app.get(
    '/menu/categories',
    { config: { permission: 'menu.read' }, schema: { operationId: 'listCategories', tags, response: { 200: categoryListResponse } } },
    (req) => inTenant(req, async (ctx) => ({ data: await categories(ctx) })),
  );

  app.post(
    '/menu/categories',
    {
      config: { permission: 'menu.write' },
      schema: { operationId: 'createCategory', tags, body: categoryCreateBody, response: { 201: categorySchema } },
    },
    async (req, reply) => {
      const category = await inTenant(req, async (ctx) => {
        const [row] = await ctx.tx.insert(menuCategories).values({ tenantId: ctx.tenant.id, ...req.body }).returning();
        await changed(ctx, row!.id);
        return { id: row!.id, name: row!.name, sort: row!.sort, productCount: 0 };
      });
      reply.code(201);
      return category;
    },
  );

  app.patch(
    '/menu/categories/:id',
    {
      config: { permission: 'menu.write' },
      schema: { operationId: 'updateCategory', tags, params: idParams, body: categoryUpdateBody, response: { 200: categorySchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { id } = req.params;
        await lockCategory(ctx, id);
        if (Object.keys(req.body).length) {
          await ctx.tx.update(menuCategories).set(req.body).where(eq(menuCategories.id, id));
          await changed(ctx, id);
        }
        return (await categories(ctx, id))[0]!;
      }),
  );

  app.delete(
    '/menu/categories/:id',
    {
      config: { permission: 'menu.write' },
      schema: { operationId: 'deleteCategory', tags, params: idParams, response: { 204: noContent } },
    },
    async (req, reply) => {
      await inTenant(req, async (ctx) => {
        const { id } = req.params;
        const category = await lockCategory(ctx, id);
        const [used] = await ctx.tx.select({ id: products.id }).from(products).where(eq(products.categoryId, id)).limit(1);
        if (used) throw new AppError('CONFLICT', { message: 'Ürünü olan kategori silinemez.' });
        await ctx.tx.delete(menuCategories).where(eq(menuCategories.id, id));
        await record(ctx, 'menu.category_deleted', 'category', id, { name: category.name });
        await changed(ctx, id);
      });
      return reply.code(204).send(null);
    },
  );

  app.get(
    '/menu/products',
    {
      config: { permission: 'menu.read' },
      schema: { operationId: 'listProducts', tags, querystring: productListQuery, response: { 200: productListResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { categoryId, includeInactive } = req.query;
        const rows = await ctx.tx
          .select()
          .from(products)
          .where(
            and(
              categoryId ? eq(products.categoryId, categoryId) : undefined,
              includeInactive ? undefined : eq(products.isActive, true),
            ),
          )
          .orderBy(asc(products.name), asc(products.id));
        return { data: await toProducts(ctx, rows) };
      }),
  );

  app.post(
    '/menu/products',
    {
      config: { permission: 'menu.write' },
      schema: { operationId: 'createProduct', tags, body: productCreateBody, response: { 201: productSchema } },
    },
    async (req, reply) => {
      const product = await inTenant(req, async (ctx) => {
        const vatRateBp = req.body.vatRateBp ?? (await settingsOf(ctx.tx)).defaultVatBp;
        const [row] = await ctx.tx.insert(products).values({ tenantId: ctx.tenant.id, ...req.body, vatRateBp }).returning();
        await changed(ctx, row!.id);
        return (await toProducts(ctx, [row!]))[0]!;
      });
      reply.code(201);
      return product;
    },
  );

  app.get(
    '/menu/products/:id',
    {
      config: { permission: 'menu.read' },
      schema: { operationId: 'getProduct', tags, params: idParams, response: { 200: productDetailSchema } },
    },
    (req) => inTenant(req, (ctx) => productDetail(ctx, req.params.id)),
  );

  app.patch(
    '/menu/products/:id',
    {
      config: { permission: 'menu.write' },
      schema: { operationId: 'updateProduct', tags, params: idParams, body: productUpdateBody, response: { 200: productSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const current = await findProduct(ctx, req.params.id, true);
        if (Object.keys(req.body).length) {
          await ctx.tx.update(products).set(req.body).where(eq(products.id, current.id));
          if (req.body.price !== undefined && req.body.price !== current.price) {
            await record(ctx, 'menu.price_changed', 'product', current.id, {
              name: current.name, from: current.price, to: req.body.price,
            });
          }
          await changed(ctx, current.id);
        }
        return (await toProducts(ctx, [await findProduct(ctx, current.id)]))[0]!;
      }),
  );

  app.delete(
    '/menu/products/:id',
    {
      config: { permission: 'menu.write' },
      schema: { operationId: 'deleteProduct', tags, params: idParams, response: { 204: noContent } },
    },
    async (req, reply) => {
      await inTenant(req, async (ctx) => {
        const product = await findProduct(ctx, req.params.id, true);
        const [sold] = await ctx.tx.select({ id: orderItems.id }).from(orderItems).where(eq(orderItems.productId, product.id)).limit(1);
        if (sold) await ctx.tx.update(products).set({ isActive: false }).where(eq(products.id, product.id));
        else await ctx.tx.delete(products).where(eq(products.id, product.id));
        await record(ctx, 'menu.product_deleted', 'product', product.id, { name: product.name });
        await changed(ctx, product.id);
      });
      return reply.code(204).send(null);
    },
  );

  app.put(
    '/menu/products/:id/recipe',
    {
      config: { permission: 'menu.write', feature: 'inventory' },
      schema: {
        operationId: 'saveRecipe', tags, params: idParams, body: recipeUpdateBody,
        response: { 200: productDetailSchema },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const product = await findProduct(ctx, req.params.id, true);
        const { items } = req.body;
        if (new Set(items.map((i) => i.ingredientId)).size !== items.length) {
          throw invalid('items', 'Aynı malzeme birden fazla kez eklenmiş.');
        }
        await ctx.tx.delete(recipeItems).where(eq(recipeItems.productId, product.id));
        if (items.length) {
          await ctx.tx.insert(recipeItems).values(items.map((i) => ({ tenantId: ctx.tenant.id, productId: product.id, ...i })));
        }
        await changed(ctx, product.id);
        return productDetail(ctx, product.id);
      }),
  );

  app.post(
    '/menu/products/:id/sold-out',
    {
      config: { permission: 'menu.soldout' },
      schema: { operationId: 'setSoldOut', tags, params: idParams, body: soldOutBody, response: { 200: productSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const product = await findProduct(ctx, req.params.id, true);
        const soldOutOn = req.body.soldOut ? await today(ctx) : null;
        await ctx.tx.update(products).set({ soldOutOn }).where(eq(products.id, product.id));
        await changed(ctx, product.id);
        return (await toProducts(ctx, [{ ...product, soldOutOn }]))[0]!;
      }),
  );

  /** Kasavana-Smith: popülerlik eşiği ortalama payın %70'i, marj eşiği ağırlıklı ortalama. */
  app.get(
    '/menu/engineering',
    {
      config: { permission: 'menu.write' },
      schema: {
        operationId: 'getMenuEngineering', tags, querystring: menuEngineeringQuery,
        response: { 200: menuEngineeringResponse },
      },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const rows = await ctx.tx.select().from(products).where(eq(products.isActive, true)).orderBy(asc(products.name));
        const sales = await salesByProduct(ctx, req.query.days);
        const lines = await recipeLines(ctx, rows.map((r) => r.id));
        const items = rows.map((p) => {
          const foodCost = foodCostOf(lines.filter((l) => l.productId === p.id));
          return {
            productId: p.id,
            categoryId: p.categoryId,
            name: p.name,
            price: p.price,
            foodCost,
            margin: netPrice(p) - foodCost,
            qtySold: sales.get(p.id)?.qty ?? 0,
            revenue: sales.get(p.id)?.revenue ?? 0,
          };
        });
        const total = items.reduce((sum, i) => sum + i.qtySold, 0);
        const popular = items.length ? (total / items.length) * 0.7 : 0;
        const avgMargin = total
          ? items.reduce((sum, i) => sum + i.margin * i.qtySold, 0) / total
          : items.reduce((sum, i) => sum + i.margin, 0) / (items.length || 1);
        return {
          data: items.map((i) => {
            const often = total > 0 && i.qtySold >= popular;
            const rich = i.margin >= avgMargin;
            const kind = often ? (rich ? 'star' : 'plowhorse') : rich ? 'puzzle' : 'dog';
            return { ...i, class: kind as 'star' | 'plowhorse' | 'puzzle' | 'dog' };
          }),
        };
      }),
  );
}
