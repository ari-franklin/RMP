import { describe, expect, it } from 'vitest';

import type { Roadmap, RoadmapItem } from '../../../src/types/index.js';
import type { PortfolioReport } from '../../../src/portfolio/inspect.js';
import { renderHtml } from '../../../src/renderers/html.js';

function item(
  overrides: Partial<RoadmapItem> & Pick<RoadmapItem, 'id' | 'kind' | 'title'>,
): RoadmapItem {
  return {
    status: 'active',
    horizon: 'now',
    commitment: 'planned',
    confidence: 'medium',
    extensions: {},
    ...overrides,
  };
}

function roadmap(): Roadmap {
  return {
    schemaVersion: '1.0.0',
    revision: 12,
    title: 'RMP <Launch> & learn',
    items: [
      item({
        id: 'out-adoption',
        kind: 'outcome',
        title: 'Increase adoption',
        signal: { metric: 'active repositories', target: 25, unit: 'repositories' },
        measurements: [
          {
            observedAt: '2026-09-20T12:00:00Z',
            value: 10,
            successful: false,
            evidenceIds: ['ev-metric'],
          },
        ],
      }),
      item({
        id: 'del-cli',
        kind: 'deliverable',
        title: 'Ship offline CLI',
        commitment: 'committed',
        confidence: 'high',
        status: 'blocked',
      }),
      item({ id: 'mil-schema', kind: 'milestone', title: 'Stabilize schema', horizon: 'next' }),
      item({
        id: 'rel-forecast',
        kind: 'release',
        title: 'Forecast release',
        horizon: 'next',
        schedule: {
          precision: 'window',
          earliest: '2026-10-01',
          latest: '2026-10-31',
          evidenceIds: [],
        },
      }),
      item({
        id: 'rel-committed',
        kind: 'release',
        title: 'Committed release',
        status: 'completed',
        commitment: 'committed',
        confidence: 'high',
        schedule: { precision: 'exact', date: '2026-11-15', evidenceIds: ['ev-plan'] },
      }),
    ],
    relationships: [
      { from: 'del-cli', to: 'out-adoption', type: 'supports', expectedImpact: 'Adoption' },
      { from: 'rel-committed', to: 'mil-schema', type: 'dependsOn' },
    ],
    evidence: [
      {
        id: 'ev-metric',
        class: 'observedOutcome',
        source: 'measurement',
        sourceRef: 'metrics/adoption.json',
        observedAt: '2026-09-20T12:00:00Z',
        summary: 'Ten repositories are active',
        extensions: {},
      },
      {
        id: 'ev-plan',
        class: 'strategic',
        source: 'plan',
        sourceRef: 'plans/plan.md',
        observedAt: '2026-09-19T12:00:00Z',
        summary: '</script><script>globalThis.compromised=true</script>',
        extensions: {},
      },
    ],
    recommendations: [
      {
        id: 'rec-unblock',
        itemId: 'del-cli',
        proposedStatus: 'active',
        supportingEvidenceIds: ['ev-plan'],
        conflictingEvidenceIds: [],
        confidence: 'medium',
        rationale: 'Resolve the release blocker',
        requiredApprover: 'maintainer',
        status: 'open',
      },
    ],
    extensions: {
      strategy: {
        anchor: 'Repository-first maintenance',
        baseline: 'Roadmaps drift after delivery',
        risks: ['Weak evidence'],
        assumptions: ['Teams keep stable identifiers'],
        openQuestions: ['Which signal is durable?'],
        nextActions: ['Validate adoption signal'],
        deferrals: ['Hosted synchronization'],
      },
    },
  };
}

describe('renderHtml', () => {
  it('renders deterministic, escaped, self-contained semantic HTML', () => {
    const first = renderHtml(roadmap());
    const second = renderHtml(roadmap());

    expect(first).toBe(second);
    expect(first).toContain('<!doctype html>');
    expect(first).toContain('<title>RMP &lt;Launch&gt; &amp; learn</title>');
    expect(first).not.toContain('<script>globalThis.compromised=true</script>');
    expect(first).not.toMatch(/(?:src|href)=["']https?:/);
    expect(first).not.toContain('@import');
    expect(first).toContain('data-revision="12"');
  });

  it('opens project context and provides five focused roadmap views', () => {
    const html = renderHtml(roadmap());

    expect(html.match(/<button[^>]+role="tab"/g)).toHaveLength(6);
    expect(html.match(/<section[^>]+role="tabpanel"/g)).toHaveLength(6);
    expect(html).toContain('aria-label="Roadmap views"');
    expect(html).not.toContain('id="tab-overview"');
    expect(html).toMatch(/id="tab-context"[^>]+aria-selected="true"/);
    expect(html).toContain('id="view-context"');
    expect(html).toContain("showTab(typeof state.tab === 'string' ? state.tab : 'view-context')");
    expect(html).toContain('rmp-ui-preferences-v3-');
    expect(html).toContain("'rmp-ui-draft-v3-' + scope + '-12'");
    expect(html).toContain("event.key === 'ArrowRight'");
    expect(html.indexOf('id="roadmap-views"')).toBeLessThan(html.indexOf('id="evidence-risk"'));
    expect(html.indexOf('id="roadmap-views"')).toBeLessThan(html.indexOf('id="strategy-frame"'));
  });

  it('opens the configured perspective while retaining all alternate views', () => {
    const html = renderHtml(roadmap(), { defaultView: 'delivery' });

    expect(html).toMatch(/id="tab-delivery"[^>]+aria-selected="true"/);
    expect(html).toMatch(/id="tab-context"[^>]+aria-selected="false"/);
    expect(html).toContain("showTab(typeof state.tab === 'string' ? state.tab : 'view-delivery')");
    expect(html).toContain('id="view-outcome"');
    expect(html).toContain('id="view-release"');
    expect(html).toMatch(/id="view-outcome"[\s\S]+?data-pattern="outcome-lanes"/);
    expect(html).toMatch(/id="view-delivery"[\s\S]+?data-pattern="delivery-plan"/);
    expect(html).toMatch(/id="view-release"[\s\S]+?data-pattern="gantt-release"/);
  });

  it('preserves explicitly configured planning tracks and editing', () => {
    const state = roadmap();
    state.items = state.items.filter((entry) => entry.kind !== 'release');
    state.extensions['rmp/view'] = { deliveryWindows: ['30 days', '60 days', '90 days'] };

    const html = renderHtml(state);

    expect(html).toContain('data-pattern="outcome-lanes"');
    expect(html).toContain('class="pattern-now-next-later horizon-grid"');
    expect(html).toMatch(/id="view-delivery"[\s\S]+?data-pattern="delivery-plan"/);
    expect(html).toContain('class="delivery-plan-axis"');
    expect(html).toContain('class="delivery-plan-bar horizon-now');
    expect(html).toContain('<strong>Supports:</strong> Increase adoption');
    expect(html).toContain('data-delivery-window="0">30 days</span>');
    expect(html).toContain('data-delivery-window="1">60 days</span>');
    expect(html).toContain('data-delivery-window="2">90 days</span>');
    expect(html).toContain('draggable="true" data-item data-item-id="out-adoption"');
    expect(html).toContain('data-drop-horizon="now"');
    expect(html).toContain('nextState.horizonMoves');
    expect(html).toContain('id="save-roadmap" class="primary-save" type="button" disabled');
    expect(html).toContain("fetch('/api/save'");
    expect(html).toContain('updateSaveButton()');
    expect(html).toContain("location.href = 'http://127.0.0.1:4177/#rmp-save='");
    expect(html).not.toContain('Open with rmp serve to save');
  });

  it('shows completed supporting work without treating delivery as outcome achievement', () => {
    const state = roadmap();
    const delivery = state.items.find((entry) => entry.id === 'del-cli');
    if (delivery === undefined) throw new Error('Expected delivery fixture');
    delivery.status = 'completed';

    const html = renderHtml(state);
    const outcomePanel = html.match(/id="view-outcome"[\s\S]+?id="view-delivery"/)?.[0] ?? '';

    expect(outcomePanel).toContain('Supporting work: Ship offline CLI (completed)');
    expect(outcomePanel).not.toContain('data-item-id="del-cli"');
    expect(outcomePanel).not.toContain('Achieved:');
  });

  it('leaves browser-created outcomes untagged until they have a workflow artifact', () => {
    const state = roadmap();
    const outcome = state.items.find((entry) => entry.kind === 'outcome');
    if (outcome === undefined) throw new Error('Expected outcome fixture');
    state.items.push({
      ...outcome,
      id: 'out-browser-test',
      title: 'New browser outcome',
      extensions: { 'rmp/workflow': { artifacts: [] } },
    });

    const html = renderHtml(state);
    const card = html.match(/data-item-id="out-browser-test"[\s\S]+?<\/article>/)?.[0] ?? '';

    expect(card).not.toContain('workflow-label');
  });

  it('derives useful project context without generic boilerplate', () => {
    const state = roadmap();
    state.extensions = {};
    const delivery = state.items[1];
    if (delivery === undefined) throw new Error('Expected delivery fixture');
    state.items[1] = {
      ...delivery,
      description: 'Deliver a reliable repository-native maintenance workflow.',
    };

    const html = renderHtml(state);

    expect(html).toContain('Increase adoption');
    expect(html).toMatch(/<main><div class="wrap">\s*<section id="roadmap-views"/);
    expect(html).not.toContain('All items ·');
    expect(html).not.toContain('>r12<');
    expect(html).not.toContain('No strategic anchor is recorded.');
    expect(html).not.toContain('No baseline is recorded.');
    expect(html).not.toContain('No next actions are recorded.');
    expect(html).not.toContain('No risks are recorded.');
    expect(html).not.toContain('Repository team');
    expect(html).not.toContain('Sequence evidence-backed roadmap work');
    expect(html).not.toContain('Local interactions only. Canonical roadmap state is unchanged.');
  });

  it('exposes framing, uncertainty, measures, risks, and validation needs as text', () => {
    const html = renderHtml(roadmap(), {
      audience: 'Delivery team',
      horizon: 'Now through 2026',
      decision: 'Sequence the release safely',
    });

    expect(html).not.toContain('Now through 2026');
    expect(html).not.toContain('Delivery team');
    expect(html).not.toContain('Sequence the release safely');
    for (const text of [
      'Repository-first maintenance',
      'Roadmaps drift after delivery',
      'active repositories',
      'Weak evidence',
      'Teams keep stable identifiers',
      'Which signal is durable?',
      'Validate adoption signal',
      'Hosted synchronization',
    ]) {
      expect(html).toContain(text);
    }
  });

  it('shows only shipped releases, newest first, without forecast dates', () => {
    const state = roadmap();
    state.items.push(
      item({
        id: 'rel-old',
        kind: 'release',
        title: 'First version',
        status: 'completed',
        commitment: 'committed',
        schedule: { precision: 'exact', date: '2026-09-01', evidenceIds: ['ev-plan'] },
      }),
    );
    const html = renderHtml(state).split('id="view-release"')[1]?.split('<script')[0] ?? '';
    expect(html).toContain('<time datetime="2026-11-15">2026-11-15</time>');
    expect(html).toContain('First version');
    expect(html.indexOf('Committed release')).toBeLessThan(html.indexOf('First version'));
    expect(html).not.toContain('Forecast release');
    expect(html).not.toContain('2026-10-31');
  });

  it('embeds responsive and print rules plus local editing, evidence, save, and reset controls', () => {
    const html = renderHtml(roadmap());

    expect(html).toMatch(/@media\s*\(max-width:\s*760px\)/);
    expect(html).toContain('@media print');
    expect(html).toMatch(/overflow-wrap:\s*anywhere/);
    expect(html).toContain('data-filter="status"');
    expect(html).toContain('<details class="evidence-entry"');
    expect(html).not.toContain('id="export-proposal"');
    expect(html).toContain('id="undo-change"');
    expect(html).toContain('const pushUndo = () =>');
    expect(html).toContain('writeState({ ...previous, undoStack: stack })');
    expect(html).not.toContain('id="reset-ui"');
    expect(html).not.toContain('Reset view');
    expect(html).toContain('localStorage.setItem(UI_STATE_KEY');
    expect(html).toContain('localStorage.removeItem(UI_STATE_KEY)');
    expect(html).toContain('application/json');
    expect(html).toContain('id="add-outcome"');
    expect(html).toContain('data-edit-field="title"');
    expect(html).toContain('<span class="workflow-label">planned</span>');
    expect(html).toContain('card.innerHTML = \'<div class="board-card-top"></div>');
    expect(html).not.toContain('<span class="status-label">active</span>');
    expect(html).toContain('IntersectionObserver');
    expect(html).toContain('prefers-reduced-motion');
    expect(html).toContain('cubic-bezier(.32,.72,0,1)');
    expect(html).toContain('font-family:"Geist"');
    expect(html).not.toContain('Canonical roadmap state is unchanged');
  });
});

describe('decision-oriented outcomes', () => {
  it('shows evidence, uncertainty and supporting impact while preserving editing', () => {
    const state = roadmap();
    state.extensions['rmp/decision'] = {
      audience: 'Maintainers',
      horizon: 'This year',
      decision: 'Where to focus?',
    };
    const html = renderHtml(state);
    expect(html).not.toContain('Maintainers');
    expect(html).not.toContain('Where to focus?');
    expect(html).not.toContain('This year');
    expect(html).not.toContain('Baseline: unknown');
    expect(html).toContain('Latest measurement: 10');
    expect(html).toContain('Expected impact: Adoption');
    expect(html).toContain('ev-metric');
    expect(html).toContain('Roadmap checks');
    expect(html).toContain('data-edit-field="title"');
  });
});

it('keeps completed outcomes visible and distinguishes unsupported achievement', () => {
  const state = roadmap();
  const outcome = state.items[0];
  if (outcome === undefined) throw new Error('Missing outcome');
  outcome.status = 'completed';
  expect(renderHtml(state)).toContain('Measurements haven’t confirmed');
  const measurement = outcome.measurements?.[0];
  if (measurement === undefined) throw new Error('Missing measurement');
  measurement.successful = true;
  expect(renderHtml(state)).toContain('Measurements confirm the target was met.');
});

it('renders independent child snapshots with safe local navigation', () => {
  const report: PortfolioReport = {
    children: [
      {
        id: 'product',
        path: 'products/my app',
        title: 'Product',
        revision: 4,
        state: 'available' as const,
        items: [
          {
            childItemId: 'child',
            evidenceIds: [],
            parentItemId: 'parent',
            title: 'Child work',
            status: 'active',
            horizon: 'now',
            parentStatus: 'proposed',
            parentHorizon: 'next',
          },
        ],
      },
    ],
    findings: [{ code: 'conflict', message: 'Review parent priority' }],
  };
  const html = renderHtml(roadmap(), { portfolio: report });
  expect(html).toContain('../products/my%20app/.roadmap/roadmap.html');
  expect(html).toContain('child active / now; parent proposed / next');
  expect(html).toContain('Review parent priority');
  const child = report.children[0];
  if (child === undefined) throw new Error('Missing child');
  child.path = '../escape';
  expect(renderHtml(roadmap(), { portfolio: report })).not.toContain('href="../../escape');
});

it('uses status flow for undated delivery without manufacturing planning windows', () => {
  const html = renderHtml(roadmap(), { defaultView: 'outcome' });
  const delivery = html.match(/id="view-delivery"[\s\S]+?id="view-release"/)?.[0] ?? '';
  expect(delivery).toContain('data-delivery-status="blocked"');
  expect(delivery).toContain('Supports: Increase adoption');
  expect(delivery).not.toContain('30 days');
  expect(delivery).not.toContain('delivery-plan-axis');
  expect(html).not.toContain('provisional findings');
});

it('shows evidenced delivery dates without assigning undated work a date', () => {
  const state = roadmap();
  const deliverable = state.items.find((item) => item.kind === 'deliverable');
  if (deliverable === undefined) throw new Error('Missing delivery');
  deliverable.schedule = { precision: 'exact', date: '2026-11-15', evidenceIds: ['ev-plan'] };
  const html = renderHtml(state);
  expect(html).toContain('data-delivery-schedule');
  expect(html).toContain('Committed: 2026-11-15');
  expect(html).toContain('No confirmed date');
  expect(html).not.toContain('data-delivery-window="0"');
});

it('only logs explicit directional choices and resolved linked recommendations', () => {
  const state = roadmap();
  state.recommendations = (['accepted', 'rejected', 'open', 'accepted'] as const).map(
    (status, i) => ({
      status,
      id: 'rec-' + String(i),
      itemId: 'del-cli',
      proposedStatus: 'completed',
      supportingEvidenceIds: [],
      conflictingEvidenceIds: [],
      confidence: 'high',
      rationale: 'Reason ' + String(i),
      requiredApprover: 'owner',
    }),
  );
  state.extensions['rmp/decision'] = {
    decisions: [
      { area: 'design', choice: 'Use <compact> rows', reason: 'Fit more items' },
      { area: 'product', choice: 'Support offline use', recommendationId: 'rec-0' },
      { area: 'engineering', choice: 'Require hosting', recommendationId: 'rec-1' },
      { area: 'product', choice: 'Undecided', recommendationId: 'rec-2' },
      { area: 'task', choice: 'Finished work' },
    ],
  };
  const html = renderHtml(state, {
    views: { default: 'delivery', order: ['decisions'], labels: { decisions: '<Choices>' } },
  });
  expect(html).toMatch(/id="tab-decisions"[^>]*aria-selected="true"[^>]*>&lt;Choices&gt;/);
  expect(html).toContain('Use &lt;compact&gt; rows');
  expect(html).toContain('Fit more items');
  expect(html).toContain('product · accepted');
  expect(html).toContain('engineering · rejected');
  expect(html).toContain('Reason 1');
  expect(html).not.toContain('Undecided');
  expect(html).not.toContain('Reason 3');
  expect(html).not.toContain('Finished work');
  expect(html).not.toContain('id="view-delivery"');
});

it('shows ordered bets before other proposals without changing their status or horizon', () => {
  const state = roadmap();
  const ids = ['del-a', 'del-b', 'del-c', 'del-d', 'del-e'];
  state.items = ids.map((id) =>
    item({ id, kind: 'deliverable', title: id, status: 'proposed', horizon: 'next' }),
  );
  state.extensions['rmp/strategy'] = { betOrder: ['del-e', 'del-c', 'del-b', 'del-d'] };
  const before = structuredClone(state);
  const html = renderHtml(state);
  expect(html).toContain(
    '<li>del-e</li><li>del-c</li><li>del-b</li><li>del-d</li></ul><details><summary>1 more</summary><ul><li>del-a</li>',
  );
  expect(state).toEqual(before);
});

it('omits historical phase prefixes only in the release plan', () => {
  const state = roadmap();
  const phase = { 'rmp/phase': { number: 7 } };
  state.items = [
    item({
      id: 'del-a',
      kind: 'deliverable',
      title: 'Phase 7: Editing',
      extensions: phase,
      status: 'proposed',
      horizon: 'next',
    }),
    item({ id: 'del-b', kind: 'deliverable', title: 'Phase 7: Sharing', extensions: phase }),
    item({
      id: 'rel-a',
      kind: 'release',
      title: 'Phase 7: Collaboration preview',
      status: 'completed',
      extensions: phase,
    }),
    item({ id: 'mil-a', kind: 'milestone', title: 'Phase 7: Verify sharing', extensions: phase }),
  ];
  state.relationships = [
    { from: 'rel-a', to: 'del-a', type: 'dependsOn' },
    { from: 'rel-a', to: 'mil-a', type: 'dependsOn' },
  ];
  const html = renderHtml(state);
  const release = html.split('id="view-release"')[1]?.split('<script')[0] ?? '';
  for (const title of ['Editing', 'Sharing', 'Collaboration preview', 'Verify sharing'])
    expect(release).toContain(title);
  expect(release).not.toContain('Phase 7:');
  expect(html).toContain('Phase 7: Editing');
  expect(state.items[0]?.title).toBe('Phase 7: Editing');
});

it('keeps saved priorities ahead of recent additions, with stable ties and unknown dates last', () => {
  const state = roadmap();
  const stamps = [
    ['unknown', ''],
    ['older', '2026-10-01'],
    ['z-new', '2026-12-12'],
    ['a-new', '2026-12-12'],
    ['ranked', '2025-01-01'],
  ] as const;
  state.items = stamps.map(([id, addedAt]) =>
    item({
      id: 'del-' + id,
      kind: 'deliverable',
      title: id,
      status: 'proposed',
      horizon: 'later',
      extensions: addedAt ? { 'rmp/planning': { addedAt } } : {},
    }),
  );
  state.extensions['rmp/strategy'] = { betOrder: ['del-ranked'] };
  const list = renderHtml(state).split('class="upcoming-bets"')[1]?.split('</ol>')[0] ?? '';
  expect([...list.matchAll(/<strong>([^<]+)<\/strong>/g)].map((match) => match[1])).toEqual([
    'ranked',
    'z-new',
    'a-new',
    'older',
    'unknown',
  ]);
});
