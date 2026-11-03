import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { inspectPortfolio } from '../../src/portfolio/inspect.js';
import type { Roadmap, RmpConfig } from '../../src/types/index.js';
import { defaultConfig } from '../../src/config/defaults.js';

const roots: string[] = [];
afterEach(async () => {
  await Promise.all(roots.splice(0).map((root) => rm(root, { recursive: true, force: true })));
});

function roadmap(id = 'del-parent'): Roadmap {
  return {
    schemaVersion: '1.0.0',
    revision: 0,
    title: id,
    items: [
      {
        id,
        kind: 'deliverable',
        title: id,
        status: 'proposed',
        horizon: 'next',
        commitment: 'planned',
        confidence: 'medium',
        extensions: {},
      },
    ],
    relationships: [],
    evidence: [],
    recommendations: [],
    extensions: {},
  };
}
function config(children: unknown): RmpConfig {
  return { ...defaultConfig, extensions: { 'rmp/portfolio': { children } } };
}
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'rmp-portfolio-'));
  roots.push(root);
  await mkdir(join(root, 'wishlist/.roadmap'), { recursive: true });
  const child = roadmap('del-child');
  child.revision = 4;
  child.items = child.items.map((item) => ({ ...item, status: 'active', horizon: 'now' }));
  await writeFile(join(root, 'wishlist/.roadmap/roadmap.json'), JSON.stringify(child));
  return {
    root,
    child,
    parent: roadmap(),
    children: [
      {
        id: 'wishlist',
        path: 'wishlist',
        mappings: [{ childItemId: 'del-child', parentItemId: 'del-parent' }],
      },
    ],
  };
}

describe('independent child roadmap inspection', () => {
  it('is opt-in and never discovers or writes undeclared children', async () => {
    const { root, parent } = await fixture();
    expect(await inspectPortfolio(root, parent, defaultConfig)).toBeUndefined();
  });
  it('exposes current revision, source fingerprint and mapped disagreements without changing either roadmap', async () => {
    const { root, parent, children } = await fixture();
    const before = JSON.stringify(parent);
    const source = await readFile(join(root, 'wishlist/.roadmap/roadmap.json'), 'utf8');
    const report = await inspectPortfolio(root, parent, config(children));
    expect(report?.children[0]).toMatchObject({
      id: 'wishlist',
      state: 'available',
      revision: 4,
      path: 'wishlist',
      items: [
        {
          childItemId: 'del-child',
          parentItemId: 'del-parent',
          status: 'active',
          horizon: 'now',
          parentStatus: 'proposed',
          parentHorizon: 'next',
        },
      ],
    });
    expect(report?.children[0]?.sourceHash).toMatch(/^sha256:/);
    expect(report?.findings.map((f) => f.code)).toContain('child-parent-disagreement');
    expect(JSON.stringify(parent)).toBe(before);
    expect(await readFile(join(root, 'wishlist/.roadmap/roadmap.json'), 'utf8')).toBe(source);
    expect(await inspectPortfolio(root, parent, config(children))).toEqual(report);
  });
  it('keeps explained scope differences visible without asking to equate the statuses', async () => {
    const { root, parent, children } = await fixture();
    const mapping = {
      childItemId: 'del-child',
      parentItemId: 'del-parent',
      rationale: 'Parent is a broader investment decision.',
    };
    const report = await inspectPortfolio(
      root,
      parent,
      config([{ ...children[0], mappings: [mapping] }]),
    );
    expect(report?.findings[0]?.code).toBe('child-scope-difference');
    expect(report?.findings[0]?.message).toContain(mapping.rationale);
  });
  it('reports missing, invalid and inconsistent child sources while retaining the parent', async () => {
    const { root, parent } = await fixture();
    await mkdir(join(root, 'bad/.roadmap'), { recursive: true });
    await writeFile(join(root, 'bad/.roadmap/roadmap.json'), '{');
    const report = await inspectPortfolio(
      root,
      parent,
      config([
        { id: 'missing', path: 'missing', mappings: [] },
        { id: 'bad', path: 'bad', mappings: [] },
      ]),
    );
    expect(report?.children.map((c) => c.state)).toEqual(['invalid', 'missing']);
    const invalid = roadmap('del-duplicate');
    invalid.items = [...invalid.items, ...structuredClone(invalid.items)];
    await writeFile(join(root, 'bad/.roadmap/roadmap.json'), JSON.stringify(invalid));
    expect(
      (await inspectPortfolio(root, parent, config([{ id: 'bad', path: 'bad', mappings: [] }])))
        ?.children[0]?.state,
    ).toBe('invalid');
  });
  it('reports broken mappings and lack of mappings rather than guessing links', async () => {
    const { root, parent, children } = await fixture();
    const report = await inspectPortfolio(
      root,
      parent,
      config([
        {
          ...children[0],
          mappings: [
            { childItemId: 'absent', parentItemId: 'del-parent' },
            { childItemId: 'del-child', parentItemId: 'absent' },
          ],
        },
      ]),
    );
    expect(report?.findings.filter((f) => f.code === 'child-mapping-broken')).toHaveLength(2);
    expect(
      (await inspectPortfolio(root, parent, config([{ ...children[0], mappings: [] }])))
        ?.findings[0]?.code,
    ).toBe('child-mappings-missing');
  });
  it('rejects traversal, self-reference and escaping symlinks', async () => {
    const { root, parent } = await fixture();
    const outside = await mkdtemp(join(tmpdir(), 'rmp-outside-'));
    roots.push(outside);
    await symlink(outside, join(root, 'escape'));
    for (const path of ['../outside', outside, '.', 'escape']) {
      const report = await inspectPortfolio(
        root,
        parent,
        config([{ id: 'unsafe', path, mappings: [] }]),
      );
      expect(report?.children[0]?.state).toBe('invalid');
      expect(report?.findings[0]?.code).toBe('child-path-invalid');
    }
  });
  it('reports malformed configuration, duplicate IDs and invalid mappings without crashing', async () => {
    const { root, parent, children } = await fixture();
    expect((await inspectPortfolio(root, parent, config('bad')))?.findings[0]?.code).toBe(
      'portfolio-config-invalid',
    );
    expect((await inspectPortfolio(root, parent, config([null])))?.findings[0]?.code).toBe(
      'portfolio-config-invalid',
    );
    expect(
      (await inspectPortfolio(root, parent, config([...children, ...children])))?.findings.some(
        (f) => f.code === 'portfolio-config-invalid',
      ),
    ).toBe(true);
    expect(
      (
        await inspectPortfolio(
          root,
          parent,
          config([{ id: 'bad', path: 'wishlist', mappings: ['invalid'] }]),
        )
      )?.findings[0]?.code,
    ).toBe('portfolio-config-invalid');
  });
});
