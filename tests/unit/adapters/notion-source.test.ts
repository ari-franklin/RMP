import { expect, it, vi } from 'vitest';
import { readLinked } from '../../../src/adapters/notion-source.js';
import {
  batch,
  config,
  json,
  page,
  pageId,
  schema,
  token,
  transport,
} from '../../helpers/notion-transport.js';

const id = pageId.replaceAll('-', '');
const other = '33333333-3333-4333-8333-333333333333';
const binding = {
  ...config,
  links: { [id]: 'del-cli' },
  statusMap: { draft: 'active' as const },
};
const run = (...responses: Response[]) =>
  readLinked(binding, { environment: () => token, transport: transport(responses) });

it('returns only linked observations with non-editorial labels', async () => {
  const p = page();
  const s = schema();
  const option = { id: 'review', name: 'Investigating' };
  s.properties.RenamedStatus.status.options = [option];
  p.properties.RenamedStatus.status = option;
  p.properties.RenamedTitle.title = [{ plain_text: 'Private project name' }];
  const t = transport([json(s), json(batch([p, { ...p, id: other }]))]);
  const result = await readLinked(
    { ...binding, statusMap: { review: 'active' } },
    { environment: () => token, transport: t },
  );
  expect(t.fetch).toHaveBeenCalledTimes(2);
  expect(result.rows).toEqual([{ page: id, option: 'review', at: p.last_edited_time }]);
  expect(result.unlinked).toBe(1);
  expect(result.health.state).toBe('fresh');
  for (const privateValue of [
    'Private project name',
    other.replaceAll('-', ''),
    option.name,
    token,
  ])
    expect(JSON.stringify(result)).not.toContain(privateValue);
});

it('follows short pages and retains an unmapped select option ID for review', async () => {
  const s = schema();
  const p = page();
  const schemaField = s.properties.RenamedStatus;
  const rowField = p.properties.RenamedStatus;
  Object.assign(schemaField, { type: 'select', select: schemaField.status, status: undefined });
  Object.assign(rowField, {
    type: 'select',
    select: { id: 'done', name: 'published' },
    status: undefined,
  });
  const result = await run(json(s), json(batch([], 'more')), json(batch([p])));
  expect(result.rows).toEqual([{ page: id, option: 'done', at: p.last_edited_time }]);
});

it.each([{ archived: true }, { in_trash: true }])(
  'omits inactive linked rows %j',
  async (flags) => {
    const result = await run(json(schema()), json(batch([{ ...page(), ...flags }])));
    expect(result).toMatchObject({ rows: [], unlinked: 0, health: { state: 'fresh' } });
  },
);

it.each([
  ['access', () => new Response(token, { status: 403 })],
  ['incomplete', () => json(batch([], 'again'))],
] as const)('discards a partial snapshot after a late %s failure', async (code, last) => {
  const result = await run(json(schema()), json(batch([page()], 'again')), last());
  expect(result.health.errorCode).toBe(code);
  expect(result.rows).toBeUndefined();
  expect(result.unlinked).toBe(0);
  expect(JSON.stringify(result)).not.toContain(token);
});

it.each([
  'parent',
  'null status',
  'unknown option',
  'long name',
  'long title',
  'malformed type',
  'composed credential',
])('rejects the entire read even for an unlinked row with %s', async (scenario) => {
  const p = { ...page(), id: other };
  const { RenamedTitle: title, RenamedStatus: status } = p.properties;
  if (scenario === 'parent') p.parent.data_source_id = other;
  if (scenario === 'null status') Object.assign(status, { status: null });
  if (scenario === 'unknown option') status.status.id = 'unknown';
  if (scenario === 'long name') status.status.name = 'x'.repeat(201);
  if (scenario === 'long title') title.title = [{ plain_text: 'x'.repeat(501) }];
  if (scenario === 'malformed type') Object.assign(status, { type: ['status'] });
  if (scenario === 'composed credential')
    title.title = [token.slice(0, 6), token.slice(6)].map((plain_text) => ({ plain_text }));
  const result = await run(json(schema()), json(batch([page(), p])));
  expect(result.health.errorCode).toBe('schema');
  expect(result.rows).toBeUndefined();
  expect(JSON.stringify(result)).not.toContain(token);
});

it('does not read credentials or fetch offline', async () => {
  const environment = vi.fn(() => token);
  const t = transport([]);
  const result = await readLinked(binding, { environment, transport: t, offline: true });
  expect(result).toEqual({ health: { provider: 'notion', state: 'offline' }, unlinked: 0 });
  expect(environment).not.toHaveBeenCalled();
  expect(t.fetch).not.toHaveBeenCalled();
});

it('ignores legacy credentials when the local token is missing', async () => {
  const environment = vi.fn((name: string) => (name === 'RMP_NOTION_TOKEN' ? undefined : token));
  const t = transport([]);
  const result = await readLinked(binding, { environment, transport: t });
  expect(result.health.errorCode).toBe('auth');
  expect(environment.mock.calls.flat()).toEqual(['RMP_NOTION_TOKEN']);
  expect(t.fetch).not.toHaveBeenCalled();
});

it('requires every mapped option to still exist before querying pages', async () => {
  const t = transport([json(schema()), json(batch([]))]);
  const result = await readLinked(
    { ...binding, statusMap: { removed: 'blocked' } },
    { environment: () => token, transport: t },
  );
  expect(result.health.errorCode).toBe('schema');
  expect(t.fetch).toHaveBeenCalledTimes(1);
});

it('reads only the process-local token by default', async () => {
  vi.stubEnv('RMP_NOTION_TOKEN', token);
  try {
    const t = transport([json(schema()), json(batch([]))]);
    const result = await readLinked(binding, { transport: t });
    expect(t.fetch.mock.calls[0]?.[1]?.headers).toMatchObject({ Authorization: `Bearer ${token}` });
    expect(result.rows).toEqual([]);
  } finally {
    vi.unstubAllEnvs();
  }
});
