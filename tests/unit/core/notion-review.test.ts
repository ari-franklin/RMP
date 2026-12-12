import { expect, it } from 'vitest';
import { createRecommendation } from '../../../src/core/create-recommendation.js';
import { review } from '../../../src/core/notion-review.js';
import { validateRoadmap } from '../../../src/schemas/index.js';
import type { NotionSourceBinding, Roadmap } from '../../../src/types/index.js';
import { canonicalJson } from '../../../src/utils/json.js';
import { config, pageId } from '../../helpers/notion-transport.js';
import { evidence, item, roadmap } from './helpers.js';

const page = pageId.replaceAll('-', '');
const row = { page, option: 'verified', at: '2026-12-12T15:00:00Z' };
const binding: NotionSourceBinding = {
  ...config,
  links: { [page]: 'del-cli' },
  statusMap: { verified: 'completed', waiting: 'blocked', investigating: 'active' },
};

it('suggests once and leaves delivery and input data untouched', () => {
  const original = roadmap();
  const rows = [row];
  const before = structuredClone({ original, rows, binding });
  const first = review(original, binding, rows);
  expect(first.recommendations).toMatchObject([
    {
      status: 'open',
      itemId: 'del-cli',
      proposedStatus: 'completed',
      requiredApprover: 'roadmap-owner',
    },
  ]);
  expect(first.evidence).toMatchObject([
    {
      source: 'notion-source',
      sourceRef: 'https://www.notion.so/' + page,
      observedAt: row.at,
      class: 'deterministic',
      extensions: { 'rmp/notion': { itemId: 'del-cli', option: 'verified' } },
    },
  ]);
  expect(first.recommendations[0]?.supportingEvidenceIds).toEqual([first.evidence[0]?.id]);
  expect(first.evidence[0]?.extensions['rmp.dev/transition']).toBeUndefined();
  expect(first.revision).toBe(original.revision + 1);
  expect(first.items).toEqual(original.items);
  expect({ original, rows, binding }).toEqual(before);
  expect(validateRoadmap(first).valid).toBe(true);
  const reloaded = JSON.parse(canonicalJson(first)) as Roadmap;
  expect(review(reloaded, binding, [{ ...row, at: '2026-12-12T15:05:00Z' }])).toEqual(first);
});

it.each([
  item({ status: 'completed' }),
  item({ status: 'cancelled' }),
  item({ kind: 'outcome', id: 'out-cli' }),
  item({ kind: 'release', id: 'rel-cli' }),
])('records a fact without suggesting changes for $kind with status $status', (target) => {
  const base = roadmap({ items: [target] });
  const result = review(base, { ...binding, links: { [page]: target.id } }, [row]);
  expect(result.evidence).toHaveLength(1);
  expect(result.items).toEqual(base.items);
  expect(result.recommendations).toEqual([]);
});

it.each(['investigating', 'unmapped', 'constructor'])(
  'records %s without a suggestion',
  (option) => {
    const result = review(roadmap(), binding, [{ ...row, option }]);
    expect(result.evidence).toHaveLength(1);
    expect(result.recommendations).toEqual([]);
  },
);

it('ignores unlinked rows and missing local targets', () => {
  const base = roadmap();
  expect(review(base, binding, [{ ...row, page: '33333333333343338333333333333333' }])).toEqual(
    base,
  );
  expect(review(base, { ...binding, links: { [page]: 'del-other' } }, [row])).toEqual(base);
});

it.each(['rejected', 'accepted'] as const)(
  'preserves a %s decision through renaming and reappearance',
  (status) => {
    const first = review(roadmap(), binding, [row]);
    expect(first.recommendations).toHaveLength(1);
    first.recommendations = first.recommendations.map((rec) => ({ ...rec, status }));
    first.items = [item({ title: 'New name' })];
    expect(review(first, binding, [])).toEqual(first);
    expect(review(first, binding, [row])).toEqual(first);
  },
);

it('retires only its own suggestion when a linked page disappears', () => {
  const local = evidence('ev-local', 'inferred', 'blocked');
  const first = review(roadmap({ evidence: [local] }), binding, [row]);
  const fact = first.evidence[1];
  if (!fact) throw new Error('Missing linked evidence');
  for (const supportingEvidence of [[local], [fact, local], [fact]]) {
    first.recommendations.push(
      createRecommendation({
        itemId: 'del-cli',
        proposedStatus: 'blocked',
        supportingEvidence,
        rationale: 'Independent review',
        requiredApprover: 'owner',
      }),
    );
  }
  const before = structuredClone(first);
  const absent = review(first, binding, []);
  expect(absent.recommendations.map((r) => r.status)).toEqual([
    'superseded',
    'open',
    'open',
    'open',
  ]);
  expect(absent.items).toEqual(first.items);
  expect(absent.revision).toBe(first.revision + 1);
  expect(first).toEqual(before);
  expect(review(absent, binding, [row])).toEqual(absent);
});

it('supersedes a prior discrepancy if the local status matches', () => {
  const first = review(roadmap(), binding, [{ ...row, option: 'waiting' }]);
  first.items = [item({ status: 'blocked' })];
  const matched = review(first, binding, [{ ...row, option: 'waiting' }]);
  expect(matched.recommendations.map((r) => r.status)).toEqual(['superseded']);
  expect(matched.evidence).toEqual(first.evidence);
});

it('tracks genuine reversals across serialized refreshes without reusing an old decision', () => {
  const first = review(roadmap(), binding, [row]);
  first.recommendations = first.recommendations.map((rec) => ({ ...rec, status: 'rejected' }));
  const second = review(first, binding, [{ ...row, option: 'waiting' }]);
  const third = review(JSON.parse(canonicalJson(second)) as Roadmap, binding, [row]);
  expect(third.recommendations.map((r) => r.status)).toEqual(['rejected', 'superseded', 'open']);
  expect(new Set(third.evidence.map((e) => e.id)).size).toBe(3);
  expect(validateRoadmap(third).valid).toBe(true);
  expect(review(third, binding, [row])).toEqual(third);
});

it('reinterprets changed mappings and links to milestones while retaining history', () => {
  const first = review(
    roadmap({ items: [item(), item({ kind: 'milestone', id: 'mil-cli' })] }),
    binding,
    [row],
  );
  const second = review(first, { ...binding, statusMap: { verified: 'blocked' } }, [row]);
  const third = review(second, { ...binding, links: { [page]: 'mil-cli' } }, [row]);
  expect(third.recommendations).toMatchObject([
    { itemId: 'del-cli', proposedStatus: 'completed', status: 'superseded' },
    { itemId: 'del-cli', proposedStatus: 'blocked', status: 'superseded' },
    { itemId: 'mil-cli', proposedStatus: 'completed', status: 'open' },
  ]);
  expect(third.items).toEqual(first.items);
});
