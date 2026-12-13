import { describe, expect, it } from 'vitest';

import type { Roadmap } from '../../../src/types/index.js';
import { renderMarkdown } from '../../../src/renderers/index.js';

const state: Roadmap = {
  schemaVersion: '1.0.0',
  revision: 3,
  title: 'Focused roadmap',
  items: [
    {
      id: 'out-focus',
      kind: 'outcome',
      title: 'Improve focus',
      status: 'active',
      horizon: 'now',
      commitment: 'planned',
      confidence: 'medium',
      signal: { metric: 'completed priorities', target: 5, unit: 'priorities' },
      extensions: {},
    },
    {
      id: 'del-current',
      kind: 'deliverable',
      title: 'Current work',
      status: 'blocked',
      horizon: 'now',
      commitment: 'committed',
      confidence: 'high',
      extensions: {},
    },
    {
      id: 'del-backlog',
      kind: 'deliverable',
      title: 'Uncommitted distant backlog',
      status: 'proposed',
      horizon: 'later',
      commitment: 'exploratory',
      confidence: 'low',
      extensions: {},
    },
  ],
  relationships: [],
  evidence: [],
  recommendations: [],
  extensions: {},
};

describe('renderMarkdown', () => {
  it('is deterministic and includes rationale, focus, risks, and revision metadata', () => {
    const first = renderMarkdown(state);
    const second = renderMarkdown(state);

    expect(first).toBe(second);
    expect(first).toContain('# Focused roadmap');
    expect(first).toContain('Revision: 3');
    expect(first).toContain('Selected format: Outcome lanes');
    expect(first).toContain('## Strategic anchor');
    expect(first).toContain('## Current focus');
    expect(first).toContain('### Blocked');
    expect(first).toContain('## Validation needs');
  });

  it('keeps later bets in the full list and out of current focus', () => {
    const markdown = renderMarkdown(state);

    expect(markdown).toContain('Current work');
    const [focus, bets] = markdown.split('## Bets and releases');
    expect(focus).not.toContain('Uncommitted distant backlog');
    expect(bets).toContain('Unranked · Uncommitted distant backlog');
  });
});

it('omits missing outcome measurements instead of repeating overview cards', () => {
  const markdown = renderMarkdown(state);
  expect(markdown).toContain('completed priorities: target 5 priorities');
  expect(markdown).not.toContain('Baseline: unknown');
  expect(markdown).not.toContain('Latest measurement: unknown');
  expect(markdown).toContain('Provisional quality findings');
});

it('includes mapped child state and explains missing or unsafe child navigation', () => {
  const report = {
    children: [
      {
        id: 'child',
        path: 'products/test',
        title: 'Product',
        revision: 3,
        state: 'available' as const,
        items: [
          {
            childItemId: 'a',
            parentItemId: 'b',
            title: 'Mapping',
            status: 'active' as const,
            horizon: 'now' as const,
            parentStatus: 'proposed' as const,
            parentHorizon: 'next' as const,
            evidenceIds: [],
          },
        ],
      },
    ],
    findings: [{ code: 'conflict', message: 'Review mismatch' }],
  };
  const markdown = renderMarkdown(state, report);
  expect(markdown).toContain('[Product](products/test/.roadmap/roadmap.html)');
  expect(markdown).toContain('child active / now; parent proposed / next');
  expect(markdown).toContain('Review mismatch');
  const child = report.children[0];
  if (child === undefined) throw new Error('Missing child');
  child.path = '../escape';
  expect(renderMarkdown(state, report)).not.toContain('[Product]');
});
