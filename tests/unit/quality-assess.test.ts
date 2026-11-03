import { describe, expect, it } from 'vitest';
import { assessRoadmap, itemEvidenceIds } from '../../src/quality/assess.js';
import { evidence, item, roadmap } from './core/helpers.js';

const framed = {
  'rmp/decision': {
    audience: 'Maintainers',
    horizon: 'This quarter',
    decision: 'What should we do next?',
  },
};
const codes = (state: ReturnType<typeof roadmap>) =>
  assessRoadmap(state).map((finding) => finding.code);

describe('assessRoadmap', () => {
  it('identifies each missing framing field without changing canonical state', () => {
    const state = roadmap({ items: [] });
    const before = structuredClone(state);
    expect(codes(state)).toEqual([
      'decision-audience-missing',
      'decision-horizon-missing',
      'decision-question-missing',
    ]);
    expect(state).toEqual(before);
    expect(assessRoadmap(state)).toEqual(assessRoadmap(state));
    expect(codes(roadmap({ items: [], extensions: framed }))).toEqual([]);
  });
  it('flags missing outcome success signals, observations and baseline', () => {
    const findings = assessRoadmap(
      roadmap({
        items: [item({ kind: 'outcome', confidence: 'medium', status: 'proposed' })],
        extensions: framed,
      }),
    );
    expect(findings.map((f) => f.code)).toEqual([
      'outcome-signal-missing',
      'outcome-measurements-missing',
      'outcome-baseline-missing',
      'item-evidence-missing',
    ]);
    expect(findings.every((f) => f.itemId === 'del-cli' && f.message.length > 25)).toBe(true);
  });
  it('distinguishes declared activity metrics from cautious heuristics', () => {
    const outcome = item({
      kind: 'outcome',
      signal: { metric: 'Number of posts published', target: 5, unit: 'posts' },
    });
    expect(codes(roadmap({ items: [outcome] }))).toContain('outcome-possible-activity-metric');
    expect(
      codes(
        roadmap({
          items: [{ ...outcome, extensions: { 'rmp/quality': { metricKind: 'activity' } } }],
        }),
      ),
    ).toContain('outcome-activity-metric');
    expect(
      codes(
        roadmap({
          items: [{ ...outcome, extensions: { 'rmp/quality': { metricKind: 'outcome' } } }],
        }),
      ),
    ).not.toContain('outcome-possible-activity-metric');
  });
  it('accepts baseline zero and linked observations and evidence', () => {
    const state = roadmap({
      extensions: framed,
      evidence: [evidence('ev', 'observedOutcome', 'active')],
      items: [
        item({
          kind: 'outcome',
          signal: { metric: 'Task completion rate', target: 90, unit: '%' },
          measurements: [
            {
              observedAt: '2026-11-03T00:00:00Z',
              value: 70,
              successful: false,
              evidenceIds: ['ev'],
            },
          ],
          extensions: {
            'rmp/quality': {
              baseline: 0,
              confidenceBasis: 'Pilot observations',
              priorityRationale: 'Largest user pain',
            },
          },
        }),
      ],
    });
    expect(assessRoadmap(state)).toEqual([]);
  });
  it.each(['quality', 'measurement', 'schedule', 'transition'])(
    'requires resolvable %s evidence links',
    (link) => {
      const candidate = item({ confidence: 'medium', status: 'proposed' });
      if (link === 'quality') candidate.extensions = { 'rmp/quality': { evidenceIds: ['ev'] } };
      if (link === 'measurement')
        candidate.measurements = [
          { observedAt: '2026-11-03T00:00:00Z', value: 1, successful: false, evidenceIds: ['ev'] },
        ];
      if (link === 'schedule') candidate.schedule = { precision: 'none', evidenceIds: ['ev'] };
      const ev = evidence('ev', 'deterministic', 'active', {
        itemId: link === 'transition' ? candidate.id : 'other',
      });
      expect(codes(roadmap({ items: [candidate], evidence: [ev] }))).not.toContain(
        'item-evidence-missing',
      );
      expect(codes(roadmap({ items: [candidate], evidence: [] }))).toContain(
        'item-evidence-missing',
      );
    },
  );
  it('asks for confidence basis, current priority rationale and next exploratory validation', () => {
    expect(codes(roadmap())).toContain('confidence-basis-missing');
    expect(codes(roadmap())).toContain('priority-rationale-missing');
    expect(
      codes(roadmap({ items: [item({ horizon: 'next', commitment: 'exploratory' })] })),
    ).toContain('validation-question-missing');
    expect(
      codes(
        roadmap({
          items: [
            item({
              extensions: {
                'rmp/quality': {
                  confidenceBasis: 'Repeated tests',
                  priorityRationale: 'Unblocks pilot',
                },
              },
            }),
          ],
        }),
      ),
    ).not.toContain('priority-rationale-missing');
    expect(
      codes(
        roadmap({
          items: [
            item({
              horizon: 'next',
              commitment: 'exploratory',
              extensions: { 'rmp/quality': { validationQuestion: 'Will users finish?' } },
            }),
          ],
        }),
      ),
    ).not.toContain('validation-question-missing');
  });
  it('retains outcome assessment in editorial workflows without imposing validation on posts', () => {
    const state = roadmap({
      extensions: { ...framed, 'content/notion-workflow': {} },
      items: [
        item({ kind: 'outcome', confidence: 'medium', status: 'proposed' }),
        item({
          id: 'post',
          confidence: 'medium',
          horizon: 'next',
          commitment: 'exploratory',
          extensions: { 'content/workflow': { source: 'notion:writing-ideas' } },
        }),
      ],
    });
    expect(codes(state)).toEqual([
      'outcome-signal-missing',
      'outcome-measurements-missing',
      'outcome-baseline-missing',
      'item-evidence-missing',
      'item-evidence-missing',
    ]);
  });
  it('collects all resolvable evidence links once in stable order', () => {
    const candidate = item({
      extensions: { 'rmp/quality': { evidenceIds: ['c', 'a', 'unknown', 42] } },
      measurements: [
        {
          observedAt: '2026-11-03T00:00:00Z',
          value: 1,
          successful: false,
          evidenceIds: ['b', 'a'],
        },
      ],
      schedule: { precision: 'none', evidenceIds: ['d', 'unknown'] },
    });
    const state = roadmap({
      items: [candidate],
      evidence: ['e', 'd', 'c', 'b', 'a'].map((id) =>
        evidence(id, 'deterministic', 'active', { itemId: id === 'e' ? candidate.id : 'other' }),
      ),
    });
    const before = structuredClone(state);
    expect(itemEvidenceIds(candidate, state)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(state).toEqual(before);
    expect(itemEvidenceIds(item(), roadmap({ evidence: [] }))).toEqual([]);
    expect(
      itemEvidenceIds(item({ extensions: { 'rmp/quality': { evidenceIds: 'a' } } }), state),
    ).toEqual(['e']);
  });
  it('treats whitespace and invalid baselines as missing', () => {
    const state = roadmap({
      extensions: { 'rmp/decision': { audience: ' ', horizon: 1, decision: null } },
      items: [
        item({
          kind: 'outcome',
          extensions: {
            'rmp/quality': { baseline: '0', confidenceBasis: ' ', priorityRationale: '' },
          },
        }),
      ],
    });
    expect(codes(state)).toContain('outcome-baseline-missing');
    expect(codes(state)).toContain('confidence-basis-missing');
    expect(codes(state)).toContain('decision-audience-missing');
  });
});
