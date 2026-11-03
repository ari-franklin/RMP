import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it } from 'vitest';
import { runSync } from '../../src/core/run-sync.js';
import { saveRoadmapChanges } from '../../src/server/local.js';
import type { PortfolioReport } from '../../src/portfolio/inspect.js';
import type { QualityFinding } from '../../src/quality/assess.js';
import type { Roadmap } from '../../src/types/index.js';

const roots: string[] = [];
type Assessment = { findings: QualityFinding[]; portfolio: PortfolioReport; revision: number };
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});
const parent: Roadmap = {
  schemaVersion: '1.0.0',
  revision: 0,
  title: 'Portfolio',
  items: [
    {
      id: 'out-usefulness',
      kind: 'outcome',
      title: 'Useful product',
      status: 'active',
      horizon: 'now',
      commitment: 'planned',
      confidence: 'medium',
      signal: { metric: 'successful gift plans', target: 5, unit: 'plans' },
      measurements: [],
      extensions: {},
    },
    {
      id: 'del-discovery',
      kind: 'deliverable',
      title: 'Discovery investment',
      status: 'proposed',
      horizon: 'next',
      commitment: 'exploratory',
      confidence: 'medium',
      extensions: {},
    },
  ],
  evidence: [],
  relationships: [
    {
      from: 'del-discovery',
      to: 'out-usefulness',
      type: 'supports',
      expectedImpact: 'Help people choose a gift.',
    },
  ],
  recommendations: [],
  extensions: {},
};
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'rmp-portfolio-sync-'));
  roots.push(root);
  await mkdir(join(root, '.roadmap'), { recursive: true });
  await mkdir(join(root, 'wishlist/.roadmap'), { recursive: true });
  await writeFile(join(root, '.roadmap/roadmap.json'), JSON.stringify(parent));
  await writeFile(
    join(root, '.roadmap/config.json'),
    JSON.stringify({
      extensions: {
        'rmp/portfolio': {
          children: [
            {
              id: 'wishlist',
              path: 'wishlist',
              mappings: [{ childItemId: 'del-catalog', parentItemId: 'del-discovery' }],
            },
          ],
        },
      },
    }),
  );
  const child = {
    ...parent,
    title: 'Wishlist',
    items: [
      { ...parent.items[1], id: 'del-catalog', title: 'Expand catalog', status: 'completed' },
    ],
    relationships: [],
    evidence: [
      {
        id: 'ev-catalog',
        class: 'deterministic',
        source: 'plan',
        sourceRef: 'plans/catalog.md',
        observedAt: '2026-11-03T12:00:00Z',
        summary: 'Catalog completion verified',
        extensions: {
          'rmp.dev/transition': { itemId: 'del-catalog', proposedStatus: 'completed' },
        },
      },
    ],
  };
  await writeFile(join(root, 'wishlist/.roadmap/roadmap.json'), JSON.stringify(child));
  return root;
}
describe('portfolio assessment on sync', () => {
  it('shows child execution evidence in the parent while preserving parent strategy and unmeasured outcomes', async () => {
    const root = await fixture();
    const childBefore = await readFile(join(root, 'wishlist/.roadmap/roadmap.json'), 'utf8');
    const result = await runSync({ root, mode: 'sync', adapters: [] });
    expect(result.roadmap).toEqual(parent);
    const report = JSON.parse(
      await readFile(join(root, '.roadmap/assessment.json'), 'utf8'),
    ) as Assessment;
    expect(report.portfolio.children[0]?.items[0]).toMatchObject({
      status: 'completed',
      evidenceIds: ['ev-catalog'],
    });
    expect(
      report.findings.some((f: { code: string }) => f.code === 'outcome-measurements-missing'),
    ).toBe(true);
    expect(report.portfolio.findings[0]?.code).toBe('child-parent-disagreement');
    expect(await readFile(join(root, 'ROADMAP.md'), 'utf8')).toContain('Wishlist');
    expect(await readFile(join(root, '.roadmap/roadmap.html'), 'utf8')).toContain('ev-catalog');
    expect(await readFile(join(root, 'wishlist/.roadmap/roadmap.json'), 'utf8')).toBe(childBefore);
    expect((await runSync({ root, mode: 'sync', adapters: [] })).changedPaths).toEqual([]);
  });
  it('assesses dry runs without writing and reports missing child state on refresh', async () => {
    const root = await fixture();
    const dry = await runSync({ root, mode: 'sync', dryRun: true, adapters: [] });
    expect(dry.changedPaths).toContain('.roadmap/assessment.json');
    await expect(readFile(join(root, '.roadmap/assessment.json'))).rejects.toThrow();
    await rm(join(root, 'wishlist/.roadmap/roadmap.json'));
    const result = await runSync({ root, mode: 'sync', adapters: [] });
    expect(result.roadmap).toEqual(parent);
    const report = JSON.parse(
      await readFile(join(root, '.roadmap/assessment.json'), 'utf8'),
    ) as Assessment;
    expect(report.portfolio.children[0]?.state).toBe('missing');
  });
  it('keeps child snapshots and quality reports current after a saved edit', async () => {
    const root = await fixture();
    await runSync({ root, mode: 'sync', adapters: [] });
    await saveRoadmapChanges(root, {
      roadmapRevision: 0,
      itemEdits: {
        'del-discovery': { title: 'Revised discovery bet', description: 'Updated scope' },
      },
    });
    const report = JSON.parse(
      await readFile(join(root, '.roadmap/assessment.json'), 'utf8'),
    ) as Assessment;
    expect(report.revision).toBe(1);
    expect(report.portfolio.children[0]?.state).toBe('available');
    expect(await readFile(join(root, '.roadmap/roadmap.html'), 'utf8')).toContain('ev-catalog');
    expect(await readFile(join(root, 'ROADMAP.md'), 'utf8')).toContain('Wishlist');
  });
});
