import {
  activityQuery, activityResponse, alertsResponse, overviewResponse, searchQuery, searchResponse,
} from '@sofra/shared';
import { requireAuth, requireTenant, type App } from '../../types';
import { activity } from './activity';
import { alerts } from './alerts';
import { overview } from './overview';
import { search } from './search';

export default async function routes(app: App): Promise<void> {
  // Her oturum açabilir; içerik role göre süzülür.
  const any = { permission: 'authenticated' } as const;
  const tags = ['overview'];

  app.get('/overview', {
    config: { permission: 'overview.read' },
    schema: { operationId: 'getOverview', tags, response: { 200: overviewResponse } },
  }, (req) => overview(requireTenant(req), requireAuth(req)));

  app.get('/activity', {
    config: any,
    schema: { operationId: 'listActivity', tags, querystring: activityQuery, response: { 200: activityResponse } },
  }, (req) => activity(requireTenant(req), requireAuth(req), req.query));

  app.get('/alerts', {
    config: any,
    schema: { operationId: 'listAlerts', tags, response: { 200: alertsResponse } },
  }, async (req) => ({ data: await alerts(requireTenant(req), requireAuth(req)) }));

  app.get('/search', {
    config: any,
    schema: { operationId: 'search', tags, querystring: searchQuery, response: { 200: searchResponse } },
  }, async (req) => ({ data: await search(requireTenant(req), requireAuth(req), req.query.q) }));
}
