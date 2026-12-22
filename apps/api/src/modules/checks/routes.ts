import { and, desc, eq, gte, lte } from 'drizzle-orm';
import {
  checkCreateBody, checkListQuery, checkListResponse, checkMoveBody, checkPointsBody, checkSchema, checkUpdateBody, checkVoidBody,
  discountBody, idParams, orderCreateBody, paymentCreateBody, paymentParams,
} from '@sofra/shared';
import { checks } from '../../db/schema';
import { paginate } from '../../lib/pagination';
import type { App } from '../../types';
import { createOrder } from '../orders/service';
import { idempotent, inTenant, keysetBefore } from './context';
import {
  addPayment, getCheck, moveCheck, redeemPoints, openCheck, requestBill, selectChecks, setDiscount, toSummary, updateCheck,
  voidCheck, voidPayment,
} from './service';

export default async function routes(app: App): Promise<void> {
  const tags = ['checks'];
  const ok = { 200: checkSchema };
  const created = { 201: checkSchema };

  app.get(
    '/checks',
    {
      config: { permission: 'floor.read' },
      schema: { operationId: 'listChecks', tags, querystring: checkListQuery, response: { 200: checkListResponse } },
    },
    (req) =>
      inTenant(req, async (ctx) => {
        const { status, channel, from, to, limit, cursor } = req.query;
        const rows = await selectChecks(ctx)
          .where(
            and(
              status ? eq(checks.status, status) : undefined,
              channel ? eq(checks.channel, channel) : undefined,
              from ? gte(checks.businessDate, from) : undefined,
              to ? lte(checks.businessDate, to) : undefined,
              keysetBefore(cursor, checks.createdAt, checks.id),
            ),
          )
          .orderBy(desc(checks.createdAt), desc(checks.id))
          .limit(limit + 1);
        const page = paginate(rows, limit, (r) => [r.check.createdAt.toISOString(), r.check.id]);
        return { ...page, data: page.data.map((r) => toSummary(r.check, r.tableLabel, r.serverName)) };
      }),
  );

  app.post(
    '/checks',
    {
      config: { permission: 'orders.create', idempotent: true },
      schema: { operationId: 'createCheck', tags, body: checkCreateBody, response: created },
    },
    (req, reply) => idempotent(req, reply, 201, async (ctx) => getCheck(ctx, await openCheck(ctx, req.body))),
  );

  app.get(
    '/checks/:id',
    { config: { permission: 'floor.read' }, schema: { operationId: 'getCheck', tags, params: idParams, response: ok } },
    (req) => inTenant(req, (ctx) => getCheck(ctx, req.params.id)),
  );

  app.patch(
    '/checks/:id',
    {
      config: { permission: 'orders.create' },
      schema: { operationId: 'updateCheck', tags, params: idParams, body: checkUpdateBody, response: ok },
    },
    (req) => inTenant(req, (ctx) => updateCheck(ctx, req.params.id, req.body)),
  );

  app.post(
    '/checks/:id/orders',
    {
      config: { permission: 'orders.create', idempotent: true },
      schema: { operationId: 'createOrder', tags, params: idParams, body: orderCreateBody, response: created },
    },
    (req, reply) =>
      idempotent(req, reply, 201, async (ctx) => {
        await createOrder(ctx, req.params.id, req.body);
        return getCheck(ctx, req.params.id);
      }),
  );

  app.post(
    '/checks/:id/payments',
    {
      config: { permission: 'checks.pay', idempotent: true },
      schema: { operationId: 'createPayment', tags, params: idParams, body: paymentCreateBody, response: created },
    },
    (req, reply) => idempotent(req, reply, 201, (ctx) => addPayment(ctx, req.params.id, req.body)),
  );

  app.delete(
    '/checks/:id/payments/:paymentId',
    {
      config: { permission: 'checks.pay' },
      schema: { operationId: 'voidPayment', tags, params: paymentParams, response: ok },
    },
    (req) => inTenant(req, (ctx) => voidPayment(ctx, req.params.id, req.params.paymentId)),
  );

  app.post(
    '/checks/:id/discount',
    {
      config: { permission: 'checks.discount' },
      schema: { operationId: 'setCheckDiscount', tags, params: idParams, body: discountBody, response: ok },
    },
    (req) => inTenant(req, (ctx) => setDiscount(ctx, req.params.id, req.body)),
  );

  app.put(
    '/checks/:id/points',
    {
      config: { permission: 'checks.pay' },
      schema: { operationId: 'setCheckPoints', tags, params: idParams, body: checkPointsBody, response: ok },
    },
    (req) => inTenant(req, (ctx) => redeemPoints(ctx, req.params.id, req.body.points)),
  );

  app.post(
    '/checks/:id/request-bill',
    { config: { permission: 'orders.create' }, schema: { operationId: 'requestBill', tags, params: idParams, response: ok } },
    (req) => inTenant(req, (ctx) => requestBill(ctx, req.params.id)),
  );

  app.post(
    '/checks/:id/move',
    {
      config: { permission: 'floor.operate' },
      schema: { operationId: 'moveCheck', tags, params: idParams, body: checkMoveBody, response: ok },
    },
    (req) => inTenant(req, (ctx) => moveCheck(ctx, req.params.id, req.body)),
  );

  app.post(
    '/checks/:id/void',
    {
      config: { permission: 'orders.void' },
      schema: { operationId: 'voidCheck', tags, params: idParams, body: checkVoidBody, response: ok },
    },
    (req) => inTenant(req, (ctx) => voidCheck(ctx, req.params.id, req.body.reason)),
  );
}
