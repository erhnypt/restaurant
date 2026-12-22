import {
  copyWeekBody, copyWeekResponse, idParams, noContent, shiftCreateBody, shiftListQuery, shiftListResponse,
  shiftSchema, shiftUpdateBody, staffCreateBody, staffListResponse, staffSchema, staffUpdateBody,
} from '@sofra/shared';
import { requireAuth, requireTenant, type App } from '../../types';
import * as service from './service';

const ctx = (req: Parameters<typeof requireTenant>[0] & Parameters<typeof requireAuth>[0]): service.Ctx => ({
  tenant: requireTenant(req),
  auth: requireAuth(req),
});

export default async function routes(app: App): Promise<void> {
  // feature yalnızca yazma rotalarında: plan düşünce mevcut veri okunabilir kalır.
  const read = { permission: 'staff.read' } as const;
  const write = { permission: 'staff.write', feature: 'staff' } as const;

  app.get('/staff', {
    config: read,
    schema: { operationId: 'listStaff', tags: ['staff'], response: { 200: staffListResponse } },
  }, async (req) => ({ data: await service.listStaff(ctx(req)) }));

  app.post('/staff', {
    config: write,
    schema: { operationId: 'createStaff', tags: ['staff'], body: staffCreateBody, response: { 201: staffSchema } },
  }, async (req, reply) => {
    reply.code(201);
    return service.createStaff(ctx(req), req.body);
  });

  app.patch('/staff/:id', {
    config: write,
    schema: { operationId: 'updateStaff', tags: ['staff'], params: idParams, body: staffUpdateBody, response: { 200: staffSchema } },
  }, (req) => service.updateStaff(ctx(req), req.params.id, req.body));

  app.delete('/staff/:id', {
    config: write,
    schema: { operationId: 'deleteStaff', tags: ['staff'], params: idParams, response: { 204: noContent } },
  }, async (req, reply) => {
    await service.deleteStaff(ctx(req), req.params.id);
    reply.code(204);
    return null;
  });

  app.get('/shifts', {
    config: { permission: 'shifts.read' },
    schema: { operationId: 'listShifts', tags: ['staff'], querystring: shiftListQuery, response: { 200: shiftListResponse } },
  }, async (req) => ({ data: await service.listShifts(ctx(req), req.query.from, req.query.to) }));

  app.post('/shifts', {
    config: write,
    schema: { operationId: 'createShift', tags: ['staff'], body: shiftCreateBody, response: { 201: shiftSchema } },
  }, async (req, reply) => {
    reply.code(201);
    return service.createShift(ctx(req), req.body);
  });

  app.post('/shifts/copy-week', {
    config: write,
    schema: { operationId: 'copyShiftWeek', tags: ['staff'], body: copyWeekBody, response: { 200: copyWeekResponse } },
  }, (req) => service.copyWeek(ctx(req), req.body.fromWeekStart, req.body.toWeekStart));

  app.patch('/shifts/:id', {
    config: write,
    schema: { operationId: 'updateShift', tags: ['staff'], params: idParams, body: shiftUpdateBody, response: { 200: shiftSchema } },
  }, (req) => service.updateShift(ctx(req), req.params.id, req.body));

  app.delete('/shifts/:id', {
    config: write,
    schema: { operationId: 'deleteShift', tags: ['staff'], params: idParams, response: { 204: noContent } },
  }, async (req, reply) => {
    await service.deleteShift(ctx(req), req.params.id);
    reply.code(204);
    return null;
  });
}
