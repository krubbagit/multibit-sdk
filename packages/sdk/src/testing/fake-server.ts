// A small HTTP server for tests of the whole client: it answers by method and path, in the shapes the real one uses.
import { L579, LOC, PLAYER } from '../rules/__tests__/helpers';
import { game579Raw } from './config-fixtures';
import { jsonResponse, makeJwt, type RecordedCall } from './fake-fetch';

export const BASE = 'https://localhost:7182/api';
export const GUID = '6f6b8f3e-0000-4000-8000-000000000001';
export const data = (body: unknown): Response => jsonResponse(200, { data: body });

export const wireSave = (gameStateId: number) => ({
  gameStateId,
  gameConfigId: 579,
  name: 'Save',
  currentTurn: 0,
  playerCharInvGuid: PLAYER,
  startLocInvGuid: LOC,
  jwtToken: makeJwt({ save: gameStateId }, `save-${gameStateId}`),
  inventory: [
    { inventoryGuid: LOC, resourceLevelId: L579.startLocation, quantity: 1, rscType: 1 },
    { inventoryGuid: PLAYER, resourceLevelId: L579.frono, quantity: 1, parentInvGuid: LOC },
    { inventoryGuid: 'gold', resourceLevelId: L579.gold, quantity: 30, parentInvGuid: PLAYER },
    { inventoryGuid: 'shop-wood', resourceLevelId: L579.wood, quantity: 20, inShop: true },
  ],
  processes: [],
});

export type Routes = Record<string, (call: RecordedCall) => Response | Promise<Response>>;

export function server(overrides: Routes = {}) {
  const calls: (RecordedCall & { route: string })[] = [];
  const routes: Routes = {
    'POST /Authentication/register': () => data({ jwtToken: makeJwt({}, 'registered'), newUser: { anonGuid: GUID } }),
    'POST /Authentication/login': () => data(makeJwt({}, 'logged-in')),
    'GET /GameConfig/579': () => data(game579Raw),
    'GET /GameState/latestForGame/579': () => jsonResponse(200, {}),
    'POST /GameState': () => data(wireSave(1)),
    [`GET /Inventories/forLocation/${LOC}`]: () => data([]),
    [`GET /Stories/forLocation/${LOC}`]: () => data([]),
    'GET /Stories/forResource/*': () => jsonResponse(400, { message: 'No story found for that resource.', code: 'story_not_found' }),
    [`GET /LocationStories/forLocation/${LOC}`]: () => data([]),
    ...overrides,
  };
  const impl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => (headers[k] = v));
    const call = { url: String(input), method: init?.method ?? 'GET', headers, body: init?.body as string | undefined, ...(init?.keepalive && { keepalive: true as const }) };
    const route = `${call.method} ${call.url.replace(BASE, '')}`;
    calls.push({ ...call, route });
    const handler = routes[route] ?? routes[route.replace(/[^/]+$/, '*')];
    if (!handler) throw new Error(`no route ${route}`);
    return handler(call);
  }) as typeof fetch;
  return {
    impl,
    calls,
    routes: () => calls.map(c => c.route),
    answer: (route: string) => routes[route],
    set: (route: string, answer: Routes[string]) => void (routes[route] = answer),
  };
}
