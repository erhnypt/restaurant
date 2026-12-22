import {
  channelsReportResponse, csvResponse, customersReportResponse, exportQuery, heatmapReportResponse, primeCostReportResponse, productsReportResponse,
  reportQuery, salesReportResponse,
} from '@sofra/shared';
import type { FastifyReply } from 'fastify';
import { requireAuth, requireTenant, type App } from '../../types';
import * as exports from './exports';
import * as service from './service';

const csv = (reply: FastifyReply, name: string, body: string) => {
  reply.type('text/csv; charset=utf-8').header('content-disposition', `attachment; filename="${name}"`);
  return body;
};

export default async function routes(app: App): Promise<void> {
  const basic = { permission: 'reports.read' } as const;
  const advanced = { permission: 'reports.read', feature: 'reports_advanced' } as const;
  const tags = ['reports'];

  app.get('/reports/sales', {
    config: basic,
    schema: { operationId: 'getSalesReport', tags, querystring: reportQuery, response: { 200: salesReportResponse } },
  }, (req) => service.sales(requireTenant(req), requireAuth(req), req.query.from, req.query.to));

  app.get('/reports/channels', {
    config: basic,
    schema: { operationId: 'getChannelsReport', tags, querystring: reportQuery, response: { 200: channelsReportResponse } },
  }, (req) => service.channels(requireTenant(req), requireAuth(req), req.query.from, req.query.to));

  app.get('/reports/customers', {
    config: basic,
    schema: { operationId: 'getCustomersReport', tags, querystring: reportQuery, response: { 200: customersReportResponse } },
  }, (req) => service.customers(requireTenant(req), requireAuth(req), req.query.from, req.query.to));

  app.get('/reports/heatmap', {
    config: advanced,
    schema: { operationId: 'getHeatmapReport', tags, querystring: reportQuery, response: { 200: heatmapReportResponse } },
  }, (req) => service.heatmap(requireTenant(req), requireAuth(req), req.query.from, req.query.to));

  app.get('/reports/prime-cost', {
    config: advanced,
    schema: { operationId: 'getPrimeCostReport', tags, querystring: reportQuery, response: { 200: primeCostReportResponse } },
  }, (req) => service.primeCost(requireTenant(req), requireAuth(req), req.query.from, req.query.to));

  app.get('/reports/products', {
    config: advanced,
    schema: { operationId: 'getProductsReport', tags, querystring: reportQuery, response: { 200: productsReportResponse } },
  }, (req) => service.products(requireTenant(req), requireAuth(req), req.query.from, req.query.to));

  app.get('/exports/sales.csv', {
    config: { permission: 'exports.read' },
    schema: { operationId: 'exportSales', tags, querystring: exportQuery, response: { 200: csvResponse } },
  }, async (req, reply) =>
    csv(reply, 'satislar.csv', await exports.salesCsv(requireTenant(req), requireAuth(req), req.query)));

  app.get('/exports/guests.csv', {
    config: { permission: 'exports.read' },
    schema: { operationId: 'exportGuests', tags, querystring: exportQuery, response: { 200: csvResponse } },
  }, async (req, reply) =>
    csv(reply, 'misafirler.csv', await exports.guestsCsv(requireTenant(req), requireAuth(req), req.query)));
}
