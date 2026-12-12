import { readFile } from 'node:fs/promises';

import { describe, expect, it } from 'vitest';

import { defaultConfig, loadConfig } from '../../../src/config/index.js';

describe('RMP configuration', () => {
  it('uses conservative default transition authority', () => {
    expect(defaultConfig.authority).toEqual({
      deterministic: 'automatic',
      corroborated: 'automatic',
      observedOutcome: 'automatic',
      inferred: 'recommendation',
      strategic: 'recommendation',
    });
  });

  it('loads a valid configuration over the defaults', () => {
    const result = loadConfig({ views: { default: 'delivery' } });

    expect(result.valid).toBe(true);
    expect(result.config?.views.default).toBe('delivery');
    expect(result.config?.authority.strategic).toBe('recommendation');
  });

  it('rejects unknown configuration fields with a JSON pointer', () => {
    const result = loadConfig({ surprise: true });

    expect(result.valid).toBe(false);
    expect(result.diagnostics).toContainEqual(
      expect.objectContaining({ pointer: '/surprise', keyword: 'additionalProperties' }),
    );
  });

  it('ships a protocol with operational agent instructions', async () => {
    const protocol = await readFile(new URL('../../../templates/RMP.md', import.meta.url), 'utf8');

    expect(protocol).toContain('## Agent lifecycle');
    expect(protocol).toContain('At the start of every task');
    expect(protocol).toContain('Before the final response after meaningful work');
    expect(protocol).toContain('then open it in Codex');
    expect(protocol).toContain('Do not use ordinary workspace file listings');
    expect(protocol).toContain('## Authority boundaries');
    expect(protocol).toContain('## Evidence receipts');
    expect(protocol).toContain('## Final response');
  });
});

it.each([
  { order: [] },
  { order: ['outcome', 'outcome'] },
  { order: ['bad'] },
  { labels: { outcome: '  ' } },
  { labels: { bad: 'Something' } },
])('rejects invalid view configuration %j', (views) => {
  expect(loadConfig({ views }).valid).toBe(false);
});

it('ships four views with context first', async () => {
  const config = loadConfig(JSON.parse(await readFile('templates/config.json', 'utf8')));
  expect(config.config?.views.order).toEqual(['context', 'outcome', 'release', 'decisions']);
  expect(config.config?.views.default).toBe('context');
});

describe('optional Notion source', () => {
  const enabled = ['local', 'notion-source'];
  const binding = {
    dataSourceId: 'a1111111-1111-4111-8111-111111111111',
    titlePropertyId: 'title',
    statusPropertyId: 'status',
    statusMap: { review: 'active', verified: 'completed' },
    links: { '22222222222242228222222222222222': 'del-cli' },
  };
  const load = (notionSource: unknown, names = enabled) =>
    loadConfig({ adapters: { enabled: names, notionSource } });

  it('accepts explicit links and preserves disabled settings', () => {
    expect(load(binding).config?.adapters).toEqual({ enabled, notionSource: binding });
    expect(load(binding, ['local']).valid).toBe(true);
    expect(loadConfig({}).config?.adapters).toEqual(defaultConfig.adapters);
  });

  it('requires settings and rejects conflicting activation', () => {
    expect(loadConfig({ adapters: { enabled } }).valid).toBe(false);
    expect(load(binding, [...enabled, 'notion']).valid).toBe(false);
  });

  it.each([
    { token: 'synthetic' },
    { dataSourceId: 'invalid' },
    { dataSourceId: binding.dataSourceId.toUpperCase() },
    { titlePropertyId: 'status' },
    { statusPropertyId: ' ' },
    { statusMap: { review: 'cancelled' } },
    { statusMap: { '': 'active' } },
    { links: {} },
    { links: { invalid: 'del-cli' } },
    { links: { ...binding.links, '33333333333343338333333333333333': 'del-cli' } },
  ])('rejects invalid binding %j', (override) => {
    expect(load({ ...binding, ...override }).valid).toBe(false);
  });
});
