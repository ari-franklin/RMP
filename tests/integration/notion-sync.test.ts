import { roadmap as baseRoadmap } from '../unit/core/helpers.js';
import { saveRoadmapChanges } from '../../src/server/local.js';
import { mkdir, mkdtemp, readFile, writeFile, readdir, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, posix } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { runSync } from '../../src/core/run-sync.js';
import { fixture as projection } from '../helpers/notion-projection.js';
import {
  batch,
  config,
  json,
  page,
  schema,
  sourceId,
  token,
  transport,
} from '../helpers/notion-transport.js';
import { executeCli } from '../../src/commands/execute.js';

async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'rmp-notion-sync-'));
  await mkdir(join(root, '.roadmap'));
  const p = projection().policy;
  p.dataSourceId = sourceId;
  p.statusOptions = { draft: 'drafting', done: 'published' };
  const roadmap = { ...projection().roadmap, extensions: { 'content/notion-workflow': p } };
  await writeFile(join(root, '.roadmap/roadmap.json'), JSON.stringify(roadmap));
  await writeFile(
    join(root, '.roadmap/config.json'),
    JSON.stringify({ ...projection().config, adapters: { enabled: ['notion'], notion: config } }),
  );
  await writeFile(join(root, '.roadmap/history.jsonl'), '');
  return root;
}
const online = () => ({
  environment: () => token,
  transport: transport([json(schema()), json(batch([page()]))]),
});
async function files(root: string) {
  const all: Record<string, string> = {};
  async function walk(dir: string) {
    for (const entry of await readdir(join(root, dir), { withFileTypes: true })) {
      const path = posix.join(dir, entry.name);
      if (entry.isDirectory()) await walk(path);
      else all[path] = await readFile(join(root, path), 'utf8');
    }
  }
  await walk('');
  return all;
}

describe('Notion sync orchestration', () => {
  it('commits complete source, roadmap, audit and views together; repeats without semantic changes', async () => {
    const root = await fixture();
    const first = await runSync({ root, mode: 'sync', notion: online() });
    expect(first.sourceHealth?.state).toBe('fresh');
    expect(first.roadmap.items).toHaveLength(1);
    expect(first.degraded).toBe(false);
    const saved = await files(root);
    expect(saved['.roadmap/sources/notion-posts.json']).toContain('A post');
    expect(saved['.roadmap/source-changes.jsonl']).toContain('policyHash');
    const second = await runSync({ root, mode: 'sync', notion: online() });
    expect(second.roadmap).toEqual(first.roadmap);
    expect(second.receipts).toEqual([]);
    expect(await files(root)).toEqual(saved);
  });
  it.each(['collect', 'dry-run'] as const)('%s has zero persistent writes', async (mode) => {
    const root = await fixture();
    const before = await files(root);
    const result = await runSync({
      root,
      mode: mode === 'collect' ? 'collect' : 'sync',
      dryRun: mode === 'dry-run',
      notion: online(),
    });
    expect(result.sourceHealth?.state).toBe('fresh');
    expect(await files(root)).toEqual(before);
  });
  it.each(['offline', 'render', 'disabled'] as const)(
    '%s never reads credentials or invokes transport',
    async (mode) => {
      const root = await fixture();
      if (mode === 'disabled') await writeFile(join(root, '.roadmap/config.json'), '{}');
      const environment = vi.fn(() => {
        throw new Error('SECRET must not read');
      });
      const fetch = vi.fn(() => {
        throw new Error('must not fetch');
      });
      const result = await runSync({
        root,
        mode: mode === 'render' ? 'render' : 'sync',
        offline: mode === 'offline',
        notion: { environment, transport: { fetch } },
      });
      expect(environment).not.toHaveBeenCalled();
      expect(fetch).not.toHaveBeenCalled();
      expect(result.degraded).toBe(false);
    },
  );
  it('keeps a credential split across title fragments out of all sync artifacts', async () => {
    const root = await fixture();
    await runSync({ root, mode: 'sync', notion: online() });
    const before = await files(root);
    const p = page();
    p.properties.RenamedTitle.title = Array.from(token, (plain_text) => ({ plain_text }));
    const result = await runSync({
      root,
      mode: 'sync',
      notion: {
        environment: () => token,
        transport: transport([json(schema()), json(batch([p]))]),
      },
    });
    expect(result.degraded).toBe(true);
    expect(result.sourceHealth).toMatchObject({ state: 'stale', errorCode: 'schema' });
    const after = await files(root);
    const cache = '.roadmap/sources/notion-posts.json';
    expect(after[cache]).toBe(before[cache]);
    expect(JSON.stringify(result)).not.toContain(token);
    for (const content of Object.values(after)) expect(content).not.toContain(token);
  });
  it('retains last good data on a late page failure and shows stale status in CLI and HTML', async () => {
    const root = await fixture();
    await runSync({ root, mode: 'sync', notion: online() });
    const before = await files(root);
    const result = await runSync({
      root,
      mode: 'sync',
      notion: {
        environment: () => token,
        transport: transport([
          json(schema()),
          json(batch([page()], 'next')),
          new Response('', { status: 403 }),
        ]),
      },
    });
    expect(result.degraded).toBe(true);
    expect(result.sourceHealth).toMatchObject({ state: 'stale', errorCode: 'access' });
    const after = await files(root);
    for (const path of [
      '.roadmap/roadmap.json',
      '.roadmap/history.jsonl',
      '.roadmap/source-changes.jsonl',
      '.roadmap/sources/notion-posts.json',
    ])
      expect(after[path]).toBe(before[path]);
    expect(after['.roadmap/roadmap.html']).toContain('Stale data');
    expect(after['.roadmap/roadmap.html']).toContain('Last synced');
    expect(JSON.stringify(result)).not.toContain(token);
    const cli = await executeCli(['sync'], {
      sync: () => Promise.resolve(result),
      install: vi.fn(),
      validate: vi.fn(),
    });
    expect(cli.exitCode).toBe(1);
    expect(cli.stderr).toContain('stale');
  });
  it('marks first-refresh failure uninitialized and offline exit successful', async () => {
    const root = await fixture();
    const result = await runSync({ root, mode: 'sync', notion: { environment: () => undefined } });
    expect(result.sourceHealth?.state).toBe('uninitialized');
    expect(result.roadmap.items).toEqual([]);
    // Verify argument plumbing with an injected repository-independent response.
    const sync = vi.fn<
      (
        options: import('../../src/core/run-sync.js').RunSyncOptions,
      ) => Promise<import('../../src/core/run-sync.js').RunSyncResult>
    >(() =>
      Promise.resolve({
        ...result,
        degraded: false,
        sourceHealth: { provider: 'notion' as const, state: 'offline' as const },
      }),
    );
    const offline = await executeCli(['sync', '--offline'], {
      sync,
      install: vi.fn(),
      validate: vi.fn(),
    });
    expect(offline.exitCode).toBe(0);
    expect(sync.mock.calls[0]?.[0]).toMatchObject({ offline: true });
  });
  it('rejects source configuration changes during collection without committing', async () => {
    const root = await fixture();
    const notion = online();
    const fetch = notion.transport.fetch;
    notion.transport.fetch = vi.fn(async (...args: Parameters<typeof fetch>) => {
      await writeFile(join(root, '.roadmap/config.json'), '{}');
      return fetch(...args);
    });
    await expect(runSync({ root, mode: 'sync', notion })).rejects.toThrow(/changed.*retry/i);
    expect((await files(root))['.roadmap/sources/notion-posts.json']).toBeUndefined();
  });
  it.each(['render', 'commit'] as const)('preserves all files on %s failure', async (failure) => {
    const root = await fixture();
    const before = await files(root);
    await expect(
      runSync({
        root,
        mode: 'sync',
        notion: online(),
        ...(failure === 'render'
          ? {
              renderHtml: () => {
                throw new Error('render failed');
              },
            }
          : {
              transactionOptions: {
                fault: (point: string) => {
                  if (point === 'after-replace') throw new Error('commit failed');
                },
              },
            }),
      }),
    ).rejects.toThrow(`${failure} failed`);
    expect(await files(root)).toEqual(before);
  });
});

it('reconciles independent local evidence when the provider fails', async () => {
  const root = await fixture();
  const value = JSON.parse(
    await readFile(join(root, '.roadmap/roadmap.json'), 'utf8'),
  ) as import('../../src/types/index.js').Roadmap;
  value.items.push({
    id: 'del-local',
    kind: 'deliverable',
    title: 'Local work',
    status: 'active',
    horizon: 'now',
    commitment: 'planned',
    confidence: 'medium',
    extensions: {},
  });
  await writeFile(join(root, '.roadmap/roadmap.json'), JSON.stringify(value));
  const result = await runSync({
    root,
    mode: 'sync',
    notion: { environment: () => undefined },
    adapters: [
      {
        identity: { provider: 'local-test', version: '1', capabilities: ['workItems'] },
        collect: () =>
          Promise.resolve({
            diagnostics: [],
            evidence: [
              {
                id: 'ev-local-done',
                kind: 'planCompletion',
                class: 'deterministic',
                observedAt: '2026-10-20T12:00:00.000Z',
                summary: 'Complete',
                itemRefs: ['del-local'],
                provenance: { provider: 'local-test', eventId: 'done', sourceRef: 'local:done' },
                data: {},
              },
            ],
          }),
      },
    ],
  });
  expect(result.degraded).toBe(true);
  expect(result.roadmap.items[0]?.status).toBe('completed');
  expect(result.receipts).toHaveLength(1);
});

it('rereads local edits made during fetch instead of overwriting them', async () => {
  const root = await fixture();
  const notion = online();
  const fetch = notion.transport.fetch;
  let changed = false;
  notion.transport.fetch = vi.fn(async (...args: Parameters<typeof fetch>) => {
    if (!changed) {
      changed = true;
      await saveRoadmapChanges(root, {
        roadmapRevision: 3,
        newOutcomes: [{ id: 'out-local', title: 'Keep this local outcome' }],
      });
    }
    return fetch(...args);
  });
  const result = await runSync({ root, mode: 'sync', notion });
  expect(result.roadmap.items.some((i) => i.id === 'out-local')).toBe(true);
  expect(result.roadmap.items).toHaveLength(2);
});

it('rejects an older in-flight generation after another sync has committed', async () => {
  const root = await fixture();
  const notion = online();
  const fetch = notion.transport.fetch;
  let changed = false;
  let saved: Record<string, string> = {};
  notion.transport.fetch = vi.fn(async (...args: Parameters<typeof fetch>) => {
    if (!changed) {
      changed = true;
      await runSync({ root, mode: 'sync', notion: online() });
      saved = await files(root);
    }
    return fetch(...args);
  });
  await expect(runSync({ root, mode: 'sync', notion })).rejects.toThrow(/changed.*retry/i);
  expect(await files(root)).toEqual(saved);
});

it('retains the stale notice on browser saves and does not replay a snapshot offline', async () => {
  const root = await fixture();
  const first = await runSync({ root, mode: 'sync', notion: online() });
  await runSync({ root, mode: 'sync', notion: { environment: () => undefined } });
  await saveRoadmapChanges(root, {
    roadmapRevision: first.roadmap.revision,
    deliveryWindows: ['Soon', 'Next', 'Later'],
  });
  expect(await readFile(join(root, '.roadmap/roadmap.html'), 'utf8')).toContain('Stale data');
  const result = await runSync({
    root,
    mode: 'sync',
    offline: true,
    notion: {
      environment: () => {
        throw new Error('secret');
      },
    },
  });
  expect(result.sourceHealth?.state).toBe('offline');
  expect(result.receipts).toEqual([]);
  expect(result.degraded).toBe(false);
});

it('rejects a whole projection with unknown vocabulary while preserving the cached generation', async () => {
  const root = await fixture();
  await runSync({ root, mode: 'sync', notion: online() });
  const before = await files(root);
  const s = schema();
  s.properties.RenamedStatus.status.options.push({ id: 'unknown', name: 'Unknown' });
  const p = page();
  p.properties.RenamedStatus.status = { id: 'unknown', name: 'Unknown' };
  const result = await runSync({
    root,
    mode: 'sync',
    notion: { environment: () => token, transport: transport([json(s), json(batch([p]))]) },
  });
  expect(result.degraded).toBe(true);
  expect(result.sourceHealth?.errorCode).toBe('schema');
  expect((await files(root))['.roadmap/sources/notion-posts.json']).toBe(
    before['.roadmap/sources/notion-posts.json'],
  );
});

it.each(['history.jsonl', 'source-changes.jsonl'])(
  'rejects corrupt %s without rewriting accepted artifacts',
  async (name) => {
    const root = await fixture();
    await writeFile(join(root, '.roadmap', name), '{}\n');
    const before = await files(root);
    await expect(runSync({ root, mode: 'sync', offline: true })).rejects.toThrow(
      /invalid.*history|invalid.*journal/i,
    );
    expect(await files(root)).toEqual(before);
  },
);

describe('read-only Notion source', () => {
  const cache = '.roadmap/sources/notion-source.json';
  const health = '.roadmap/sources/notion-source-health.json';
  const html = '.roadmap/roadmap.html';
  const id = page().id.replaceAll('-', '');
  const binding = {
    dataSourceId: sourceId,
    titlePropertyId: 'title',
    statusPropertyId: 'status',
    links: { [id]: 'del-cli' },
    statusMap: { draft: 'blocked' },
  };
  async function configure(root: string, overrides: object = {}, enabled = true) {
    await writeFile(
      join(root, '.roadmap/config.json'),
      JSON.stringify({
        adapters: {
          enabled: enabled ? ['notion-source'] : [],
          notionSource: { ...binding, ...overrides },
        },
      }),
    );
  }
  async function setup() {
    const root = await fixture();
    await writeFile(join(root, '.roadmap/roadmap.json'), JSON.stringify(baseRoadmap()));
    await configure(root);
    return root;
  }
  const sync = (root: string) => runSync({ root, mode: 'sync', notion: online() });
  const denied = { environment: () => undefined };
  it('previews counts without writes, then persists a single linked suggestion and no transition', async () => {
    const root = await setup();
    const before = await files(root);
    const dry = await runSync({ root, mode: 'sync', dryRun: true, notion: online() });
    expect(dry.roadmap.recommendations).toHaveLength(1);
    expect(dry.diagnostics).toContain(
      JSON.stringify({ linked: 1, unlinked: 0, missing: 0, unknown: 0 }),
    );
    const collect = await runSync({ root, mode: 'collect', notion: online() });
    expect(collect.sourceHealth?.state).toBe('fresh');
    expect(await files(root)).toEqual(before);
    const first = await sync(root);
    expect(first.roadmap.items).toEqual(baseRoadmap().items);
    expect(first.receipts).toEqual([]);
    expect(first.evidence).toHaveLength(1);
    expect(first.recommendations).toHaveLength(1);
    const good = await files(root);
    expect(good[cache]).toContain(id);
    expect(good[health]).toContain('fresh');
    expect(good['.roadmap/sources/notion-health.json']).toBeUndefined();
    for (const path of [html, 'ROADMAP.md']) {
      expect(good[path]).toContain('Ship the CLI');
      expect(good[path]).toContain('Notion suggests blocked');
      expect(good[path]).toContain('Changed at');
      expect(good[path]).toContain('https://www.notion.so/' + id);
    }
    for (const secret of ['A post', token, 'attacker.invalid'])
      expect(JSON.stringify([good, dry, collect])).not.toContain(secret);
    expect((await sync(root)).roadmap).toEqual(first.roadmap);
    expect(await files(root)).toEqual(good);
  });
  it('keeps the complete generation through a late failure, save, render and offline sync', async () => {
    const root = await setup();
    const first = await sync(root);
    const good = await files(root);
    const failed = await runSync({
      root,
      mode: 'sync',
      notion: {
        environment: () => token,
        transport: transport([
          json(schema()),
          json(batch([], 'next')),
          new Response(token, { status: 403 }),
        ]),
      },
    });
    expect(failed.sourceHealth).toMatchObject({
      state: 'stale',
      lastSuccessfulAt: first.sourceHealth?.lastSuccessfulAt,
    });
    expect(failed.roadmap).toEqual(first.roadmap);
    const cli = await executeCli(['sync'], {
      sync: () => Promise.resolve(failed),
      install: vi.fn(),
      validate: vi.fn(),
    });
    expect(cli.exitCode).toBe(1);
    expect(cli.stderr).not.toContain(token);
    await saveRoadmapChanges(root, {
      roadmapRevision: first.roadmap.revision,
      deliveryWindows: ['Soon', 'Next', 'Later'],
    });
    const environment = vi.fn(() => token);
    const fetch = vi.fn<typeof globalThis.fetch>();
    const notion = { environment, transport: { fetch } };
    for (const mode of ['save', 'render', 'offline']) {
      if (mode !== 'save')
        await runSync({
          root,
          mode: mode === 'render' ? 'render' : 'sync',
          offline: mode === 'offline',
          notion,
        });
      const after = await files(root);
      for (const path of [html, 'ROADMAP.md']) {
        expect(after[path]).toContain(
          path === html
            ? mode === 'offline'
              ? 'Offline, no refresh attempted'
              : 'Stale data'
            : mode === 'offline'
              ? 'no refresh was attempted'
              : 'Notion data is stale',
        );
        expect(after[path]).toContain(first.sourceHealth?.lastSuccessfulAt);
        expect(after[path]).toContain('Notion suggests blocked');
      }
      expect(after[cache]).toEqual(good[cache]);
      expect(after['.roadmap/history.jsonl']).toEqual(good['.roadmap/history.jsonl']);
      expect(JSON.stringify(after)).not.toContain(token);
    }
    expect(environment).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  });
  it.each(['disconnect', 'source', 'mapping', 'cache', 'health', 'hash', 'missing cache'])(
    'does not reuse an unrelated or broken generation after %s',
    async (change) => {
      const root = await setup();
      const first = await sync(root);
      if (change === 'disconnect') await configure(root, {}, false);
      if (change === 'source')
        await configure(root, { dataSourceId: '33333333-3333-4333-8333-333333333333' });
      if (change === 'mapping') await configure(root, { statusMap: { draft: 'active' } });
      if (change === 'cache' || change === 'health')
        await writeFile(join(root, change === 'cache' ? cache : health), '{');
      if (change === 'missing cache') await unlink(join(root, cache));
      if (change === 'hash') {
        const text = await readFile(join(root, cache), 'utf8');
        await writeFile(join(root, cache), text.replace('draft', 'done'));
      }
      const environment = vi.fn(() => undefined);
      const result = await runSync({ root, mode: 'sync', notion: { environment } });
      if (change === 'disconnect') {
        expect(environment).not.toHaveBeenCalled();
        expect(result.sourceHealth).toBeUndefined();
      } else expect(result.sourceHealth?.state).toBe('uninitialized');
      expect(result.roadmap).toEqual(first.roadmap);
      const saved = await files(root);
      for (const path of [html, 'ROADMAP.md']) {
        expect(saved[path]).not.toContain('Notion suggests blocked');
        expect(saved[path]).not.toContain(
          path === html ? 'Notion data synced' : 'Notion data is current',
        );
        if (change !== 'disconnect')
          expect(saved[path]).toContain(
            path === html ? 'No successful refresh yet' : 'not completed a successful refresh',
          );
      }
    },
  );
  it.each(['config', 'save', 'health'])(
    'rejects a result after a concurrent %s edit',
    async (change) => {
      const root = await setup();
      const first = await sync(root);
      let expected: Record<string, string> = {};
      const notion = {
        environment: () => token,
        transport: transport([
          async () => {
            if (change === 'config') await configure(root, {}, false);
            if (change === 'save')
              await saveRoadmapChanges(root, {
                roadmapRevision: first.roadmap.revision,
                newOutcomes: [{ id: 'out-local', title: 'Local' }],
              });
            if (change === 'health') await runSync({ root, mode: 'sync', notion: denied });
            expected = await files(root);
            return json(schema());
          },
          json(batch([page()])),
        ]),
      };
      await expect(runSync({ root, mode: 'sync', notion })).rejects.toThrow(/changed.*retry/i);
      expect(await files(root)).toEqual(expected);
    },
  );

  it('keeps local evidence authoritative with or without a generic source', async () => {
    const run = async (connected: boolean) => {
      const root = await setup();
      await configure(root, {}, connected);
      return runSync({
        root,
        mode: 'sync',
        now: '2026-12-12T12:00:00Z',
        notion: online(),
        adapters: [
          {
            identity: { provider: 'git', version: '1', capabilities: ['workItems'] },
            collect: () =>
              Promise.resolve({
                diagnostics: [],
                evidence: [
                  {
                    id: 'ev-local-done',
                    kind: 'planCompletion',
                    class: 'deterministic',
                    observedAt: '2026-10-20T12:00:00.000Z',
                    summary: 'Complete',
                    itemRefs: ['del-cli'],
                    provenance: { provider: 'git', eventId: 'done', sourceRef: 'local:done' },
                    data: {},
                  },
                ],
              }),
          },
        ],
      });
    };
    const control = await run(false);
    const linked = await run(true);
    expect(control.receipts).toHaveLength(1);
    expect(linked.receipts).toEqual(control.receipts);
    expect(linked.roadmap.items).toEqual(control.roadmap.items);
    expect(linked.roadmap.recommendations).toEqual([]);
    expect(linked.evidence).toHaveLength(2);
  });

  it('keeps independent reviews of the same fact separate and rejects unsafe source links', async () => {
    const root = await setup();
    const result = await sync(root);
    const rec = result.roadmap.recommendations[0];
    const fact = result.roadmap.evidence[0];
    if (!fact || !rec) throw new Error('Missing linked suggestion');
    result.roadmap.recommendations.push({
      ...rec,
      id: 'rec-independent',
      rationale: 'Independent review',
      proposedStatus: 'completed',
    });
    fact.sourceRef = 'https://example.org/untrusted';
    await writeFile(join(root, '.roadmap/roadmap.json'), JSON.stringify(result.roadmap));
    await runSync({ root, mode: 'render' });
    const saved = await files(root);
    expect(saved['ROADMAP.md']).toContain('Independent review');
    expect(saved[html]).not.toContain('href="https://example.org/untrusted"');
    expect(saved[html]).not.toContain('Notion suggests');
  });

  it('does not accept an old roadmap when an edit leaves the revision unchanged', async () => {
    const root = await setup();
    const notion = {
      environment: () => token,
      transport: transport([
        async () => {
          await writeFile(
            join(root, '.roadmap/roadmap.json'),
            JSON.stringify(baseRoadmap({ title: 'Edited' })),
          );
          return json(schema());
        },
        json(batch([page()])),
      ]),
    };
    await expect(runSync({ root, mode: 'sync', notion })).rejects.toThrow(/changed.*retry/i);
    expect((await files(root))[cache]).toBeUndefined();
  });

  it('keeps first failure and offline notices distinct through local renders', async () => {
    const root = await setup();
    for (const offline of [false, true]) {
      await runSync({ root, mode: 'sync', notion: denied, offline });
      const rendered = await runSync({ root, mode: 'render' });
      expect(rendered.sourceHealth?.state).toBe(offline ? 'offline' : 'uninitialized');
      const saved = await files(root);
      expect(saved[html]).toContain('No successful refresh yet');
      expect(saved[cache]).toBeUndefined();
    }
  });

  it('rolls back the entire generic generation if a transactional write fails', async () => {
    const root = await setup();
    const before = await files(root);
    await expect(
      runSync({
        root,
        mode: 'sync',
        notion: online(),
        transactionOptions: {
          fault: (point) => {
            if (point === 'after-replace') throw new Error('interrupted');
          },
        },
      }),
    ).rejects.toThrow('interrupted');
    expect(await files(root)).toEqual(before);
  });
});
