import { expect, it } from 'vitest';
import { readLinked } from '../../src/adapters/notion-source.js';
import { loadConfig } from '../../src/config/load.js';
import { review } from '../../src/core/notion-review.js';
import { validateRoadmap } from '../../src/schemas/index.js';
import { canonicalJson } from '../../src/utils/json.js';
import {
  batch,
  json,
  page,
  schema,
  sourceId,
  token,
  transport,
} from '../helpers/notion-transport.js';
import { roadmap } from '../unit/core/helpers.js';

it('keeps a linked suggestion stable across a saved roadmap and renamed Notion option', async () => {
  const linked = page();
  const id = linked.id.replaceAll('-', '');
  const config = loadConfig({
    adapters: {
      enabled: ['notion-source'],
      notionSource: {
        dataSourceId: sourceId,
        titlePropertyId: 'title',
        statusPropertyId: 'status',
        links: { [id]: 'del-cli' },
        statusMap: { verified: 'completed' },
      },
    },
  });
  const binding = config.config?.adapters.notionSource;
  if (!binding) throw new Error('Missing test binding');
  const original = roadmap();
  let current = original;
  for (const name of ['Verified', 'Checked']) {
    const source = schema();
    const option = { id: 'verified', name };
    source.properties.RenamedStatus.status.options = [option];
    linked.properties.RenamedStatus.status = option;
    const unlinked = { ...linked, id: '33333333-3333-4333-8333-333333333333' };
    const read = await readLinked(binding, {
      environment: () => token,
      transport: transport([json(source), json(batch([unlinked], 'next')), json(batch([linked]))]),
    });
    expect(read.unlinked).toBe(1);
    if (!read.rows) throw new Error('Expected a complete read');
    const saved = canonicalJson(review(current, binding, read.rows));
    expect(saved).not.toContain('A post');
    expect(saved).not.toContain(unlinked.id.replaceAll('-', ''));
    expect(saved).not.toContain(token);
    const validated = validateRoadmap(JSON.parse(saved));
    if (!validated.valid) throw new Error(JSON.stringify(validated.diagnostics));
    current = validated.value;
    expect(current.items).toEqual(original.items);
    expect(current.revision).toBe(original.revision + 1);
    expect(current.evidence).toHaveLength(1);
    expect(current.recommendations).toMatchObject([
      { itemId: 'del-cli', proposedStatus: 'completed', status: 'open' },
    ]);
  }
});
