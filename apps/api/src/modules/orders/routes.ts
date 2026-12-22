import { and, desc, eq, gte, inArray, lte, sql } from 'drizzle-orm';
import { advancePermission,
  idParams, orderBoardQuery, orderBoardResponse, orderItemDeleteQuery, orderItemParams, orderItemsAddBody,
  orderListQuery, orderListResponse, orderSchema, orderStatusBody, orderUpdateBody,
} from '@sofra/shared';
import { checks, orderItems, orders } from '../../db/schema';
import { paginate } from '../../lib/pagination';
import { assertPermission } from '../../plugins/permission';
import type { App } from '../../types';
import { idempotent, inTenant, keysetBefore, settingsOf, today } from '../checks/context';
import { addItems, getOrder, loadOrders, removeItem, setOrderStatus, updateOrder } from './service';

/** Panodaki "servis edildi" sütununda gösterilen en çok fiş. */
const SERVED_ON_BOARD = 20;

export default async function routes(app: App): Promise<void> {
  const tags = ['orders'];

  app.get(
    '/orders/board',
    {
      config: { permission: 'orders.read' },
      schema: { operationId: 'getOrderBoard', tags, querystring: orderBoardQuery, response: { 200: orderBoardResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { station, channel } = req.query;
        const filter = and(
          channel ? eq(checks.channel, channel) : undefined,
          station
            ? inArray(
                orders.id,
                ctx.tx.select({ id: orderItems.orderId }).from(orderItems).where(eq(orderItems.station, station)),
              )
            : undefined,
        );
        const active = await loadOrders(ctx, {
          where: and(inArray(orders.status, ['new', 'preparing', 'ready']), filter),
          orderBy: [desc(orders.isRush), sql`${orders.createdAt} asc`, sql`${orders.id} asc`],
        });
        const served = await loadOrders(ctx, {
          where: and(eq(orders.status, 'served'), eq(orders.businessDate, await today(ctx)), filter),
          orderBy: [desc(orders.servedAt), desc(orders.id)],
          limit: SERVED_ON_BOARD,
        });
        return { data: [...active, ...served], targetMin: (await settingsOf(ctx.tx)).ticketTargetMin };
      }),
  );

  app.get(
    '/orders',
    {
      config: { permission: 'orders.read' },
      schema: { operationId: 'listOrders', tags, querystring: orderListQuery, response: { 200: orderListResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { status, from, to, limit, cursor } = req.query;
        const rows = await loadOrders(ctx, {
          where: and(
            status ? eq(orders.status, status) : undefined,
            from ? gte(orders.businessDate, from) : undefined,
            to ? lte(orders.businessDate, to) : undefined,
            keysetBefore(cursor, orders.createdAt, orders.id),
          ),
          orderBy: [desc(orders.createdAt), desc(orders.id)],
          limit: limit + 1,
        });
        return paginate(rows, limit, (o) => [o.createdAtDate.toISOString(), o.id]);
      }),
  );

  app.get(
    '/orders/:id',
    {
      config: { permission: 'orders.read' },
      schema: { operationId: 'getOrder', tags, params: idParams, response: { 200: orderSchema } },
    },
    (req) => inTenant(req, (ctx) => getOrder(ctx, req.params.id)),
  );

  app.patch(
    '/orders/:id',
    {
      config: { permission: 'orders.create' },
      schema: { operationId: 'updateOrder', tags, params: idParams, body: orderUpdateBody, response: { 200: orderSchema } },
    },
    (req) => inTenant(req, (ctx) => updateOrder(ctx, req.params.id, req.body)),
  );

  app.post(
    '/orders/:id/status',
    {
      config: { permission: 'orders.advance' },
      schema: { operationId: 'setOrderStatus', tags, params: idParams, body: orderStatusBody, response: { 200: orderSchema } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        if (req.body.to === 'cancelled') {
          await getOrder(ctx, req.params.id); // 404 izin denetiminden önce
          assertPermission(req, 'orders.void');
        } else {
          const { status } = await getOrder(ctx, req.params.id);
          assertPermission(req, advancePermission(status, req.body.to));
        }
        return setOrderStatus(ctx, req.params.id, req.body);
      }),
  );

  app.post(
    '/orders/:id/items',
    {
      config: { permission: 'orders.create', idempotent: true },
      schema: { operationId: 'addOrderItems', tags, params: idParams, body: orderItemsAddBody, response: { 201: orderSchema } },
    },
    (req, reply) => idempotent(req, reply, 201, (ctx) => addItems(ctx, req.params.id, req.body.items)),
  );

  app.delete(
    '/orders/:id/items/:itemId',
    {
      config: { permission: 'orders.create' },
      schema: {
        operationId: 'removeOrderItem', tags, params: orderItemParams, querystring: orderItemDeleteQuery,
        response: { 200: orderSchema },
      },
    },
    (req) => inTenant(req, (ctx) => removeItem(ctx, req, req.params.id, req.params.itemId, req.query)),
  );
}
