import { test, expect } from '@playwright/test';
import { readFile, writeFile, readdir } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import type { Roadmap } from '../../src/types/index.js';
import { createPackedFixture, runCli, run } from './package-fixture.js';

test('installed source preserves local decisions through refresh, failure, save and disconnect', async ({
  page,
}) => {
  const f = await createPackedFixture();
  const pkg = join(f.packageRoot, 'node_modules', 'roadmap-maintenance-protocol');
  const folder = join(f.root, '.roadmap');
  const read = (file: string) => readFile(join(folder, file), 'utf8');
  await runCli(f, ['init', '--non-interactive', '--accept-agents-update']);
  const history = await read('history.jsonl');
  const base = JSON.parse(await read('roadmap.json')) as Roadmap;
  const outcome = base.items.find((i) => i.id === 'out-adoption');
  const search = base.items.find((i) => i.id === 'del-cli');
  if (!outcome || !search) throw Error('Missing starter items');
  outcome.title = 'Faster search';
  outcome.horizon = 'next';
  search.title = 'Search beta';
  base.items.push({ ...search, id: 'del-export', title: 'Export beta' });
  await writeFile(join(folder, 'roadmap.json'), JSON.stringify(base));
  const dataSourceId = '11111111-1111-4111-8111-111111111111';
  const row = '22222222-2222-4222-8222-222222222222';
  const control = '33333333-3333-4333-8333-333333333333';
  const config = JSON.parse(await read('config.json')) as Record<string, unknown>;
  const configure = (enabled: boolean) =>
    writeFile(
      join(folder, 'config.json'),
      JSON.stringify({
        ...config,
        adapters: {
          enabled: enabled ? ['notion-source'] : [],
          notionSource: {
            dataSourceId,
            titlePropertyId: 'title',
            statusPropertyId: 'state',
            statusMap: { review: 'blocked', active: 'active' },
            links: {
              [row.replaceAll('-', '')]: 'del-cli',
              [control.replaceAll('-', '')]: 'del-export',
            },
          },
        },
      }),
    );
  await configure(true);
  const options = [
    { id: 'review', name: 'In review' },
    { id: 'active', name: 'Working' },
  ];
  const schema = {
    object: 'data_source',
    id: dataSourceId,
    properties: {
      Name: { name: 'Name', id: 'title', type: 'title' },
      State: { name: 'State', id: 'state', type: 'select', select: { options } },
    },
  };
  const result = {
    object: 'list',
    has_more: false,
    next_cursor: null,
    results: [row, control].map((id, index) => ({
      id,
      object: 'page',
      parent: { type: 'data_source_id', data_source_id: dataSourceId },
      in_trash: false,
      archived: false,
      last_edited_time: '2026-12-12T09:00:00Z',
      properties: {
        Name: { id: 'title', type: 'title', title: [{ plain_text: 'Private synthetic row' }] },
        State: { id: 'state', type: 'select', select: options[index] },
      },
    })),
  };
  const mock = join(f.packageRoot, 'reader.mjs');
  async function prepare(replies: unknown[]) {
    await writeFile(
      mock,
      [
        "process.env.RMP_NOTION_TOKEN='fixture-secret-only'",
        'process.env.RMP_NOTION_SOURCE_ID=' + JSON.stringify(dataSourceId),
        'const replies=' + JSON.stringify(replies),
        "Date.now=()=>Date.parse('2026-12-12T10:00:00Z')",
        'globalThis.fetch=async()=>{const next=replies.shift();return next===403?new Response(null,{status:403}):Response.json(next)}',
      ].join('\n'),
    );
  }
  const preload = ['--import', pathToFileURL(mock).href];
  const invoke = (...args: string[]) =>
    run(process.execPath, [...preload, f.cli, 'sync', '--root', f.root, '--json', ...args], f.root);
  const open = async () => {
    await page.goto(pathToFileURL(join(folder, 'roadmap.html')).href);
    await page.locator('#tab-context').click();
  };
  const notice = page.locator('[data-source-health]');
  const suggestions = page.locator('#view-context [aria-labelledby="notion-reviews"] li');
  await prepare([403]);
  await expect(invoke()).rejects.toMatchObject({ code: 1 });
  await open();
  await expect(notice).toContainText('No successful refresh yet');
  await expect(suggestions).toHaveCount(0);
  const release = async () => {
    await page.locator('#tab-release').click();
    await expect(
      page
        .locator('#view-release .active-bets article[data-status="active"]')
        .filter({ hasText: 'Search beta' }),
    ).toBeVisible();
  };
  await release();
  await prepare([schema, result]);
  const before = await read('roadmap.json');
  const preview = await invoke('--dry-run');
  expect(await read('roadmap.json')).toBe(before);
  expect(JSON.parse(preview.stdout)).toMatchObject({
    result: {
      dryRun: true,
      receipts: [],
      recommendations: [{ itemId: 'del-cli', proposedStatus: 'blocked' }],
    },
  });
  const first = await invoke();
  await open();
  await expect(notice).toContainText('Notion data synced');
  await expect(notice).toContainText('10:00 UTC');
  await expect(suggestions).toHaveCount(1);
  await expect(suggestions).toContainText('Search beta — Notion suggests blocked');
  await expect(suggestions).toContainText('Changed at 2026-12-12T09:00:00Z');
  await expect(suggestions.getByRole('link', { name: 'Source' })).toHaveAttribute(
    'href',
    'https://www.notion.so/' + row.replaceAll('-', ''),
  );
  await release();
  const saved = await read('roadmap.json');
  expect(JSON.parse(saved)).toMatchObject({ items: base.items });
  const cache = await read('sources/notion-source.json');
  await invoke();
  expect(await read('roadmap.json')).toBe(saved);
  await runCli(f, ['sync', '--offline']);
  await open();
  await expect(notice).toContainText('Offline, no refresh attempted');
  await expect(notice).toContainText('10:00 UTC');
  await expect(suggestions).toHaveCount(1);
  await prepare([schema, { ...result, results: [], has_more: true, next_cursor: 'next' }, 403]);
  await expect(invoke()).rejects.toMatchObject({ code: 1 });
  expect(await read('roadmap.json')).toBe(saved);
  expect(await read('sources/notion-source.json')).toBe(cache);
  const installed = (await import(
    pathToFileURL(join(pkg, 'dist/index.js')).href
  )) as typeof import('../../src/index.js');
  const server = await installed.startLocalServer({ root: f.root, port: 0 });
  try {
    await page.goto(server.url);
    await page.locator('#tab-context').click();
    await expect(notice).toContainText('Stale data');
    await expect(suggestions).toHaveCount(1);
    await expect(suggestions).toContainText('Notion suggests blocked');
    await page.locator('#tab-outcome').click();
    const card = page.locator('[data-drop-horizon="next"] [data-item-id="out-adoption"]');
    await expect(card).toContainText('Faster search');
    await card.dragTo(page.locator('#view-outcome [data-drop-horizon="now"]'), {
      sourcePosition: { x: 6, y: 6 },
    });
    await Promise.all([
      page.waitForEvent('load'),
      page.getByRole('button', { name: 'Save roadmap', exact: true }).click(),
    ]);
    await page.locator('#tab-outcome').click();
    await expect(
      page.locator('[data-drop-horizon="now"] [data-item-id="out-adoption"]'),
    ).toContainText('Faster search');
    await expect(notice).toContainText('Stale data');
    await expect(notice).toContainText('10:00 UTC');
  } finally {
    await server.close();
  }
  await configure(false);
  await runCli(f, ['sync']);
  await open();
  await expect(notice).toHaveCount(0);
  await expect(suggestions).toHaveCount(0);
  await release();
  expect(await read('history.jsonl')).toBe(history);
  const artifacts = [
    preview.stdout,
    preview.stderr,
    first.stdout,
    first.stderr,
    await read('../ROADMAP.md'),
  ];
  for (const file of await readdir(folder, { recursive: true, withFileTypes: true })) {
    if (file.isFile()) artifacts.push(await readFile(join(file.parentPath, file.name), 'utf8'));
  }
  for (const value of ['fixture-secret-only', 'Private synthetic row'])
    expect(artifacts.join('\n')).not.toContain(value);

  const guide = await readFile(join(pkg, 'docs/notion-provider.md'), 'utf8');
  expect(await readFile(join(pkg, 'README.md'), 'utf8')).toContain('docs/notion-provider.md');
  const example = guide.split("node --input-type=module <<'JS'\n")[1]?.split('\nJS\n')[0];
  if (!example) throw Error('Missing schema inspection command');
  await prepare([schema]);
  const inspection = await run(
    process.execPath,
    [...preload, '--input-type=module', '-e', example],
    f.packageRoot,
  );
  expect(inspection.stdout).toContain(
    '["State","state","select",[["review","In review"],["active","Working"]]]',
  );
});
