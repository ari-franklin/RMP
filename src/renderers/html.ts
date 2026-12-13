import { createHash } from 'node:crypto';

import { assessRoadmap } from '../quality/assess.js';
import type { PortfolioReport } from '../portfolio/inspect.js';
import type { RoadmapFormat } from '../formats/index.js';
import type {
  Roadmap,
  RoadmapItem,
  RoadmapView,
  RmpConfig,
  TransitionReceipt,
} from '../types/index.js';
import {
  buildRoadmapViewModel,
  workSummary,
  notionReviews,
  measureLabel,
  releasePlan,
  releaseStatus,
  horizonLabels,
  directionalDecisions,
  outcomeDetails,
  childRoadmapLink,
  type ProjectedItem,
  type RoadmapProjection,
} from './view-model.js';

/** Trusted application code only; never loaded from repository configuration. */
export type HtmlTransform = (html: string, roadmap: Roadmap) => string;

export interface HtmlRenderOptions {
  showNotionReviews?: boolean;
  portfolio?: PortfolioReport;
  stateScope?: string;
  audience?: string;
  horizon?: string;
  decision?: string;
  format?: RoadmapFormat;
  defaultView?: RoadmapView;
  history?: readonly TransitionReceipt[];
  views?: RmpConfig['views'];
}

interface StrategyFrame {
  anchor: string;
  baseline: string;
  risks: string[];
  assumptions: string[];
  openQuestions: string[];
  nextActions: string[];
  deferrals: string[];
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function stringList(value: unknown): string[] {
  return Array.isArray(value)
    ? value.filter((entry): entry is string => typeof entry === 'string')
    : [];
}

function strategyFrame(roadmap: Roadmap): StrategyFrame {
  const strategy = roadmap.extensions.strategy ?? roadmap.extensions['rmp/strategy'] ?? {};
  const outcomes = roadmap.items.filter((item) => item.kind === 'outcome');
  const anchor = outcomes.find((item) => item.status === 'active') ?? outcomes[0];
  const statusCounts = new Map<string, number>();
  for (const item of roadmap.items) {
    statusCounts.set(item.status, (statusCounts.get(item.status) ?? 0) + 1);
  }
  const baseline = [...statusCounts.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([status, count]) => `${String(count)} ${status}`)
    .join(' · ');
  return {
    anchor:
      typeof strategy.anchor === 'string'
        ? strategy.anchor
        : (anchor?.title ?? 'Roadmap intent has not been defined.'),
    baseline:
      typeof strategy.baseline === 'string'
        ? strategy.baseline
        : `${String(roadmap.items.length)} roadmap items · ${baseline || 'no delivery state'}`,
    risks: stringList(strategy.risks),
    assumptions: stringList(strategy.assumptions),
    openQuestions: stringList(strategy.openQuestions),
    nextActions: stringList(strategy.nextActions),
    deferrals: stringList(strategy.deferrals),
  };
}

function list(values: string[], empty: string): string {
  const entries = values.length === 0 ? [empty] : values;
  return `<ul>${entries.map((entry) => `<li>${escapeHtml(entry)}</li>`).join('')}</ul>`;
}

function itemCard(item: ProjectedItem): string {
  const signal = item.signal;
  const measure =
    signal === undefined
      ? ''
      : `<p><strong>Measure:</strong> ${escapeHtml(signal.metric)}: target ${String(signal.target)} ${escapeHtml(signal.unit)}</p>`;
  const description =
    item.description === undefined
      ? ''
      : `<p class="item-description">${escapeHtml(item.description)}</p>`;
  const schedule =
    item.scheduleLabel === undefined
      ? ''
      : `<p class="schedule">${escapeHtml(item.scheduleLabel)}</p>`;
  return `<article class="roadmap-card commitment-${item.commitment} status-${item.status}" draggable="true" data-item data-item-id="${escapeHtml(item.id)}" data-status="${item.status}" data-horizon="${item.horizon}">
    <div class="card-heading"><h4>${escapeHtml(item.title)}</h4><span class="status-label">${escapeHtml(item.status)}</span></div>
    <p class="item-id">${escapeHtml(item.kind)} · ${escapeHtml(item.horizon)} · ${escapeHtml(item.id)}</p>${description}
    <p><strong>Commitment:</strong> ${escapeHtml(item.commitment)} · <strong>Confidence:</strong> ${escapeHtml(item.confidence)}</p>
    ${measure}${schedule}
  </article>`;
}

function workflowStage(roadmap: Roadmap): 'designed' | 'planned' | undefined {
  const references = roadmap.evidence.map((entry) => entry.sourceRef.toLowerCase());
  if (references.some((reference) => /(^|\/)plan\.md(?:#|$)/.test(reference))) return 'planned';
  if (references.some((reference) => /(^|\/)design\.md(?:#|$)/.test(reference))) return 'designed';
  return undefined;
}

function overviewCard(
  item: ProjectedItem,
  stage?: 'designed' | 'planned',
  editable = false,
): string {
  const description =
    item.description === undefined
      ? editable
        ? '<p contenteditable="true" data-edit-field="description" data-placeholder="Describe the outcome"></p>'
        : ''
      : `<p${editable ? ' contenteditable="true" data-edit-field="description"' : ''}>${escapeHtml(item.description)}</p>`;
  const workflow = item.extensions['rmp/workflow'];
  const workflowArtifacts =
    typeof workflow === 'object' &&
    'artifacts' in workflow &&
    Array.isArray((workflow as { artifacts?: unknown }).artifacts)
      ? (workflow as { artifacts: unknown[] }).artifacts.filter(
          (artifact): artifact is string => typeof artifact === 'string',
        )
      : undefined;
  const effectiveArtifacts =
    workflowArtifacts === undefined && item.id.startsWith('out-browser-') ? [] : workflowArtifacts;
  const itemStage =
    effectiveArtifacts === undefined
      ? stage
      : effectiveArtifacts.some((artifact) => /(^|\/)plan\.md(?:#|$)/i.test(artifact))
        ? 'planned'
        : effectiveArtifacts.some((artifact) => /(^|\/)design\.md(?:#|$)/i.test(artifact))
          ? 'designed'
          : undefined;
  const stageTag =
    itemStage === undefined ? '' : `<span class="workflow-label">${itemStage}</span>`;
  return `<article class="board-card commitment-${item.commitment} status-${item.status}" draggable="true" data-item data-item-id="${escapeHtml(item.id)}" data-status="${item.status}" data-horizon="${item.horizon}">
    <div class="board-card-top">${stageTag}</div>
    <h4${editable ? ' contenteditable="true" data-edit-field="title"' : ''}>${escapeHtml(item.title)}</h4>${description}
    <footer><span>${escapeHtml(item.confidence)} confidence</span><code>${escapeHtml(item.id)}</code></footer>
  </article>`;
}

function outcomeSummary(item: ProjectedItem, roadmap: Roadmap): string {
  const details = outcomeDetails(item, roadmap);
  return details.length ? `<details><summary>Details</summary>${list(details, '')}</details>` : '';
}

function nowNextLater(
  items: ProjectedItem[],
  namespace: string,
  stage?: 'designed' | 'planned',
  editable = false,
  roadmap?: Roadmap,
): string {
  return `<div class="pattern-now-next-later horizon-grid">${(['now', 'next', 'later'] as const)
    .map((horizon) => {
      const laneItems = items.filter((item) => item.horizon === horizon);
      return `<section class="lane" data-drop-horizon="${horizon}" aria-labelledby="lane-${namespace}-${horizon}">
        <h3 id="lane-${namespace}-${horizon}">${horizonLabels[horizon]} <span class="lane-count">${String(laneItems.length)}</span></h3>
        ${laneItems.map((item) => overviewCard(item, stage, editable).replace('</footer>', `</footer>${roadmap === undefined ? '' : outcomeSummary(item, roadmap)}`)).join('') || '<p class="muted">No items in this horizon.</p>'}
      </section>`;
    })
    .join('')}</div>`;
}

function deliveryPlan(projection: RoadmapProjection, roadmap: Roadmap): string {
  const viewExtension = roadmap.extensions['rmp/view'];
  const configuredWindows =
    typeof viewExtension === 'object' && 'deliveryWindows' in viewExtension
      ? stringList((viewExtension as { deliveryWindows?: unknown }).deliveryWindows)
      : [];
  const deliveryWindows = configuredWindows;
  if (configuredWindows.length !== 3) {
    if (projection.items.length === 0) return '<p>No delivery work yet.</p>';
    const evidenced = (item: ProjectedItem): boolean =>
      item.schedule?.precision !== undefined &&
      item.schedule.precision !== 'none' &&
      item.schedule.evidenceIds.some((id) => roadmap.evidence.some((entry) => entry.id === id));
    const rows = (items: ProjectedItem[]): string =>
      items
        .map((item) => {
          const support = projection.relationships
            .filter((entry) => entry.type === 'supports' && entry.from === item.id)
            .map(
              (entry) =>
                roadmap.items.find((candidate) => candidate.id === entry.to)?.title ?? entry.to,
            );
          return `<article class="roadmap-card" data-item data-status="${item.status}" data-horizon="${item.horizon}"><h4>${escapeHtml(item.title)}</h4><p>${escapeHtml(item.status)} · ${horizonLabels[item.horizon]} · ${escapeHtml(item.confidence)} confidence</p><p>Supports: ${support.length === 0 ? 'Outcome link not recorded' : support.map(escapeHtml).join(' · ')}</p><p>${evidenced(item) ? escapeHtml(item.scheduleLabel ?? 'Schedule evidence recorded; date unavailable') : 'No confirmed date'}</p></article>`;
        })
        .join('');
    if (projection.items.some(evidenced))
      return `<div data-delivery-schedule>${rows(projection.items)}</div>`;
    return `<div class="delivery-status-flow">${(
      ['active', 'blocked', 'proposed', 'completed', 'cancelled'] as const
    )
      .map((status) => {
        const items = projection.items.filter((item) => item.status === status);
        return items.length === 0
          ? ''
          : `<section data-delivery-status="${status}"><h3>${escapeHtml(status)} (${String(items.length)})</h3>${rows(items)}</section>`;
      })
      .join('')}</div>`;
  }
  const deliverables = projection.items.filter((item) => item.kind === 'deliverable');
  const milestones = projection.items.filter((item) => item.kind === 'milestone');
  const outcomesById = new Map(
    roadmap.items.filter((item) => item.kind === 'outcome').map((item) => [item.id, item]),
  );
  const milestoneIds = new Set(milestones.map((item) => item.id));
  const claimed = new Set<string>();
  const row = (item: ProjectedItem, child = false): string =>
    `<div class="delivery-plan-row${child ? ' delivery-plan-child' : ''}" data-item data-status="${item.status}" data-horizon="${item.horizon}">
      <div class="delivery-plan-label"><strong>${escapeHtml(item.title)}</strong><span>${escapeHtml(item.status)} · ${escapeHtml(item.confidence)} confidence</span></div>
      <div class="delivery-plan-track" aria-label="${escapeHtml(item.horizon)} horizon"><span class="delivery-plan-bar horizon-${item.horizon} status-${item.status}">${escapeHtml(item.horizon)}</span></div>
    </div>`;
  const groups = deliverables
    .map((deliverable) => {
      const supportedOutcomes = projection.relationships
        .filter(
          (relationship) =>
            relationship.type === 'supports' && relationship.from === deliverable.id,
        )
        .map((relationship) => outcomesById.get(relationship.to))
        .filter((item): item is RoadmapItem => item !== undefined);
      const children = projection.relationships
        .filter(
          (relationship) =>
            relationship.type === 'delivers' &&
            relationship.to === deliverable.id &&
            milestoneIds.has(relationship.from),
        )
        .map((relationship) => milestones.find((item) => item.id === relationship.from))
        .filter((item): item is ProjectedItem => item !== undefined);
      children.forEach((item) => claimed.add(item.id));
      const outcomeLinks =
        supportedOutcomes.length === 0
          ? '<p class="delivery-plan-outcomes delivery-plan-outcomes-missing">Outcome link not recorded</p>'
          : `<p class="delivery-plan-outcomes"><strong>Supports:</strong> ${supportedOutcomes.map((item) => escapeHtml(item.title)).join(' · ')}</p>`;
      return `<section class="delivery-plan-group"><header class="delivery-plan-group-heading"><h3>${escapeHtml(deliverable.title)} <span>${String(children.length + 1)}</span></h3>${outcomeLinks}</header>${row(deliverable)}${children.map((item) => row(item, true)).join('')}</section>`;
    })
    .join('');
  const unassigned = milestones.filter((item) => !claimed.has(item.id));
  const remaining =
    unassigned.length === 0
      ? ''
      : `<section class="delivery-plan-group"><h3>Other outputs <span>${String(unassigned.length)}</span></h3>${unassigned.map((item) => row(item, true)).join('')}</section>`;
  if (!groups && !remaining) return '<p>No delivery work yet.</p>';
  return `<div class="pattern-delivery-plan"><div class="delivery-plan-axis"><span>Output</span><span contenteditable="true" role="textbox" aria-label="Edit first delivery window" data-delivery-window="0">${escapeHtml(deliveryWindows[0] ?? '')}</span><span contenteditable="true" role="textbox" aria-label="Edit second delivery window" data-delivery-window="1">${escapeHtml(deliveryWindows[1] ?? '')}</span><span contenteditable="true" role="textbox" aria-label="Edit third delivery window" data-delivery-window="2">${escapeHtml(deliveryWindows[2] ?? '')}</span></div>${groups}${remaining}</div>`;
}

function outcomeLanes(
  items: ProjectedItem[],
  stage?: 'designed' | 'planned',
  roadmap?: Roadmap,
): string {
  return `<div class="outcome-actions"><button id="add-outcome" type="button">+ Add outcome</button></div><div class="pattern-outcome-lanes">${nowNextLater(items, 'outcomes', stage, true, roadmap)}</div>`;
}

function matrix(items: ProjectedItem[]): string {
  const rows = items
    .map(
      (item) =>
        `<tr data-item data-status="${item.status}" data-horizon="${item.horizon}"><th scope="row">${escapeHtml(item.title)}</th><td>${escapeHtml(item.confidence)}</td><td>${escapeHtml(item.commitment)}</td><td>${escapeHtml(item.status)}</td></tr>`,
    )
    .join('');
  return `<div class="pattern-strategy-choice table-wrap"><table><thead><tr><th>Option</th><th>Evidence</th><th>Reversibility</th><th>Recommendation</th></tr></thead><tbody>${rows}</tbody></table></div>`;
}

function milestones(items: ProjectedItem[]): string {
  return `<ol class="pattern-milestones marker-path">${items.map((item) => `<li>${itemCard(item)}</li>`).join('') || '<li>No milestones are defined.</li>'}</ol>`;
}

function opportunityTree(items: ProjectedItem[]): string {
  return `<div class="pattern-opportunity-tree tree" role="tree">${items.map((item) => `<div role="treeitem">${itemCard(item)}</div>`).join('') || '<p>No discovery lineage is defined.</p>'}</div>`;
}

function portfolio(items: ProjectedItem[]): string {
  return `<div class="pattern-portfolio-bets portfolio-grid">${items.map(itemCard).join('') || '<p>No portfolio bets are defined.</p>'}</div>`;
}

function quarterly(items: ProjectedItem[]): string {
  return `<div class="pattern-quarterly-lanes quarter-grid">${(['now', 'next', 'later'] as const)
    .map(
      (horizon) =>
        `<section><h3>${horizon === 'now' ? 'Current window' : horizon === 'next' ? 'Next window' : 'Later window'}</h3>${
          items
            .filter((item) => item.horizon === horizon)
            .map(itemCard)
            .join('') || '<p>No planned work.</p>'
        }</section>`,
    )
    .join('')}</div>`;
}

function dashboard(items: ProjectedItem[]): string {
  const active = items.filter((item) => item.status === 'active').length;
  const blocked = items.filter((item) => item.status === 'blocked').length;
  return `<div class="pattern-dashboard"><dl class="metrics"><div><dt>Items</dt><dd>${String(items.length)}</dd></div><div><dt>Active</dt><dd>${String(active)}</dd></div><div><dt>Blocked</dt><dd>${String(blocked)}</dd></div></dl><div class="dashboard-rows">${items.map(itemCard).join('')}</div></div>`;
}

function gantt(plan: ReturnType<typeof releasePlan>): string {
  const outcomeNames = (items: ProjectedItem[], separator = ' · ') =>
    items
      .map((o) => `<span data-outcome-ref="${escapeHtml(o.id)}">${escapeHtml(o.title)}</span>`)
      .join(separator) || '<span class="muted">No linked outcome</span>';
  const statusSuffix = (item: ProjectedItem) => {
    const label = releaseStatus(item);
    return label ? ` · ${label}` : '';
  };
  const summary = (items: ProjectedItem[]) =>
    items
      .map((i) => `<div class="release-detail">${escapeHtml(i.title)}${statusSuffix(i)}</div>`)
      .join('');
  const groups = new Map<string, string[]>();
  for (const { bet, outcomes, checkpoints } of plan.active) {
    const name = outcomeNames(outcomes);
    const rows = groups.get(name) ?? [];
    rows.push(
      `<article data-item data-status="${bet.status}" data-horizon="${bet.horizon}"><strong>${escapeHtml(bet.title)}</strong>${summary(checkpoints)}</article>`,
    );
    groups.set(name, rows);
  }
  const active = groups.size
    ? `<section class="active-bets"><h2>In progress</h2>${[...groups].map(([name, rows]) => `<section><h3>${name}</h3><div>${rows.join('')}</div></section>`).join('')}</section>`
    : '';
  const upcoming = plan.upcoming.length
    ? `<section class="upcoming-bets"><h2>Upcoming bets</h2><ol>${plan.upcoming
        .map(
          ({ bet, rank, outcomes }) =>
            `<li${rank === 1 && bet.status !== 'blocked' ? ' class="next-bet"' : ''} data-item data-status="${bet.status}" data-horizon="${bet.horizon}"><span class="bet-rank">${rank === null ? 'Unranked' : String(rank)}</span><div><strong>${escapeHtml(bet.title)}</strong>${bet.status === 'blocked' ? '<span class="bet-blocked">Blocked</span>' : ''}</div><div class="bet-outcomes">${outcomes.length ? `<span class="bet-label">${outcomes.length === 1 ? 'Outcome' : 'Outcomes'}</span>` : ''}${outcomeNames(outcomes, '<br>')}</div></li>`,
        )
        .join('')}</ol></section>`
    : '';
  const timeline = [true, false]
    .map((dated) => {
      const rows = plan.timeline
        .filter((row) => Boolean(row.end) === dated)
        .map(
          ({ bet, end, outcomes }) =>
            `<li data-item data-status="${bet.status}" data-horizon="${bet.horizon}">${end ? `<time datetime="${escapeHtml(end)}">${escapeHtml(end)}</time>` : ''}<div><strong>${escapeHtml(bet.title)}</strong>${statusSuffix(bet)}<div class="bet-outcomes">${outcomeNames(outcomes, '<br>')}</div></div></li>`,
        )
        .join('');
      if (!rows) return '';
      return `<section><h2>${dated ? 'Expected completion' : 'No expected end date'}</h2><ol>${rows}</ol></section>`;
    })
    .join('');
  const bets = timeline
    ? `<div class="bet-switch" role="group" aria-label="Bet view"><button type="button" aria-pressed="true" aria-controls="bet-priority">Priority</button><button type="button" aria-pressed="false" aria-controls="bet-timeline">Timeline</button></div><div id="bet-priority">${upcoming}${active}</div><section id="bet-timeline" class="bet-timeline" hidden>${timeline}</section>`
    : '';
  const history = plan.releases
    .map(
      ({ release, published, outcomes, bets: related, checkpoints }) =>
        `<div class="timeline-row timeline-event" data-item data-status="${release.status}" data-horizon="${release.horizon}">${published ? `<time datetime="${escapeHtml(published)}">${escapeHtml(published)}</time>` : '<span class="muted">Date unknown</span>'}<span class="timeline-dot" aria-hidden="true"></span><div><strong>${escapeHtml(release.title)}</strong>${release.description ? `<div class="release-detail">${escapeHtml(release.description)}</div>` : ''}${outcomes.length ? `<div class="release-outcome">${outcomeNames(outcomes)}</div>` : ''}${summary([...related, ...checkpoints])}</div></div>`,
    )
    .join('');
  return (
    bets +
      (history
        ? `<div class="release-timeline"><section class="release-dated"><h3>Release history <span>${String(plan.releases.length)}</span></h3><div class="timeline">${history}</div></section></div>`
        : '') || '<p>No open bets or past releases.</p>'
  );
}

function pattern(
  format: RoadmapFormat,
  projection: RoadmapProjection,
  plan: ReturnType<typeof releasePlan>,
  namespace = 'roadmap',
): string {
  const content = (() => {
    switch (format) {
      case 'outcome-lanes':
        return outcomeLanes(projection.items);
      case 'now-next-later':
        return nowNextLater(projection.items, namespace);
      case 'strategy-choice':
        return matrix(projection.items);
      case 'milestones':
        return milestones(projection.items);
      case 'opportunity-tree':
        return opportunityTree(projection.items);
      case 'portfolio-bets':
        return portfolio(projection.items);
      case 'quarterly-lanes':
        return quarterly(projection.items);
      case 'dashboard':
        return dashboard(projection.items);
      case 'gantt-release':
        return gantt(plan);
    }
  })();
  return `<div class="pattern pattern-${format}" data-pattern="${format}">${content}</div>`;
}

function relationshipList(roadmap: Roadmap): string {
  if (roadmap.relationships.length === 0) return '<p>No dependencies are recorded.</p>';
  return `<ul class="relationships">${roadmap.relationships
    .map(
      (relationship) =>
        `<li data-item data-status="relationship" data-horizon="all"><code>${escapeHtml(relationship.from)}</code> ${escapeHtml(relationship.type)} <code>${escapeHtml(relationship.to)}</code>${relationship.expectedImpact === undefined ? '' : `: ${escapeHtml(relationship.expectedImpact)}`}</li>`,
    )
    .join('')}</ul>`;
}

function evidenceList(roadmap: Roadmap): string {
  if (roadmap.evidence.length === 0) return '<p>No evidence is recorded.</p>';
  return roadmap.evidence
    .map(
      (evidence) =>
        `<details class="evidence-entry"><summary>${escapeHtml(evidence.summary)} <span class="badge">${escapeHtml(evidence.class)}</span></summary><dl><dt>Source</dt><dd>${escapeHtml(evidence.source)}</dd><dt>Reference</dt><dd>${escapeHtml(evidence.sourceRef)}</dd><dt>Observed</dt><dd>${escapeHtml(evidence.observedAt)}</dd></dl></details>`,
    )
    .join('');
}

function optionalListSection(title: string, values: string[]): string {
  return values.length === 0 ? '' : `<section><h3>${title}</h3>${list(values, '')}</section>`;
}

function styles(): string {
  return `:root{--bg:#f4f6f8;--surface:#fff;--text:#17212b;--muted:#5a6875;--line:#cfd8df;--green:#13784d;--amber:#9a6400;--blue:#2f63ad;--red:#a33131;--soft-green:#e9f7f0;--soft-amber:#fff5df;--soft-blue:#edf3fc;--soft-red:#fbecec}*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font-family:ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;line-height:1.45}main{padding:20px}.wrap{max-width:1480px;margin:auto}header{display:flex;align-items:end;justify-content:space-between;gap:24px;border-bottom:3px solid var(--text);padding:6px 0 14px}h1,h2,h3,h4{line-height:1.2;letter-spacing:0}.muted,.pattern-note,.item-id,.lane-count{color:var(--muted)}.strategy-grid,.decision-grid,.evidence-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.strategy-grid>div,.decision-grid>section{border-left:3px solid var(--line);padding-left:12px}.rendering-notes{margin:14px 0;color:var(--muted)}.toolbar{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin:10px 0}.toolbar label{display:grid;gap:3px;font-size:.78rem;font-weight:700;color:var(--muted)}.toolbar button,.toolbar select,.tabs button{font:inherit}.toolbar button,.toolbar select{min-height:34px;border:1px solid #aebbc5;background:var(--surface);padding:5px 9px}.tabs{display:flex;gap:2px;border-bottom:1px solid var(--line);overflow-x:auto}.tabs button{border:0;border-bottom:3px solid transparent;background:transparent;padding:9px 12px;white-space:nowrap}.tabs button[aria-selected="true"]{border-color:var(--blue);font-weight:800}.tabs button:focus-visible,.toolbar button:focus-visible,.toolbar select:focus-visible,summary:focus-visible{outline:3px solid #f0a929;outline-offset:2px}#roadmap-views{margin-top:16px}#roadmap-heading{font-size:1.1rem;margin:0}.tabpanel{padding:12px 0}.tabpanel>h3{position:absolute;left:-10000px}.tabpanel[hidden]{display:none}.board-scroll{overflow-x:auto;border:1px solid var(--line);background:var(--surface)}.roadmap-board{display:grid;grid-template-columns:180px repeat(3,minmax(280px,1fr));min-width:1040px}.board-corner,.board-column-head{position:sticky;top:0;z-index:2;background:#edf1f4;border-bottom:1px solid var(--line);padding:10px 12px;font-size:.78rem;font-weight:800;text-transform:uppercase}.board-column-head{display:flex;justify-content:space-between;border-left:1px solid var(--line)}.board-column-head span{color:var(--muted)}.board-row-label{background:#f7f9fa;border-top:1px solid var(--line);padding:14px 12px}.board-row-label strong,.board-row-label span{display:block}.board-row-label span{margin-top:4px;color:var(--muted);font-size:.78rem}.board-cell{display:grid;align-content:start;gap:8px;min-height:96px;border-top:1px solid var(--line);border-left:1px solid var(--line);padding:8px}.board-card{border:1px solid #b9c6cf;border-left:4px solid var(--amber);border-radius:5px;background:var(--soft-amber);padding:10px;box-shadow:0 1px 2px #17212b12;overflow-wrap:anywhere}.board-card.commitment-committed{border-left-color:var(--green);background:var(--soft-green)}.board-card.commitment-exploratory{border-left-color:var(--blue);border-left-style:dashed;background:var(--soft-blue)}.board-card.status-blocked{border-left-color:var(--red);background:var(--soft-red)}.board-card-top,.board-card footer{display:flex;align-items:center;justify-content:space-between;gap:8px}.commitment-label{color:var(--muted);font-size:.67rem;font-weight:800;text-transform:uppercase}.board-card h4{margin:7px 0 5px;font-size:.92rem}.board-card p{margin:0 0 8px;color:#34424e;font-size:.79rem}.board-card footer{color:var(--muted);font-size:.7rem}.board-card code{font-size:.66rem}.horizon-grid,.portfolio-grid,.quarter-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}.lane-stack,.dashboard-rows,.delivery-stack{display:grid;gap:12px}.delivery-group{margin:0 0 16px}.delivery-group>h3{display:flex;align-items:center;justify-content:space-between;margin:0 0 8px;font-size:.78rem;text-transform:uppercase}.lane-count{font-size:.8rem;font-weight:600}.roadmap-card{background:var(--surface);border:1px solid var(--line);border-left:5px solid var(--amber);border-radius:7px;padding:14px;margin:10px 0;overflow-wrap:anywhere;break-inside:avoid}.commitment-committed{border-left-color:var(--green)}.commitment-exploratory{border-left-style:dashed;border-left-color:var(--blue)}.status-blocked{outline:2px solid var(--red)}.card-heading{display:flex;align-items:flex-start;justify-content:space-between;gap:10px}.card-heading h4{margin:0;min-width:0}.status-label,.badge{display:inline-flex;flex:0 0 auto;white-space:nowrap;border:1px solid currentColor;border-radius:999px;padding:2px 7px;font-size:.68rem;font-weight:800}.item-description{margin:.7rem 0}.table-wrap{overflow-x:auto}table{width:100%;border-collapse:collapse;background:var(--surface)}th,td{border:1px solid var(--line);padding:10px;text-align:left}.marker-path{border-left:3px solid var(--line);padding-left:24px}.tree [role="treeitem"]{margin-left:clamp(0px,4vw,48px)}.metrics{display:grid;grid-template-columns:repeat(3,1fr);gap:10px}.metrics div{background:var(--surface);border:1px solid var(--line);padding:12px}.metrics dd{font-size:1.5rem;font-weight:800;margin:0}.timeline{display:grid;gap:10px}.timeline-row{display:grid;grid-template-columns:minmax(130px,1fr) 2fr;gap:10px;align-items:center}.timeline-bar,.timeline-marker{display:block;padding:8px;border:1px solid var(--green);background:#e8f5ee}.timeline-marker{border-style:dashed;border-color:var(--amber);background:#fff7df}.legend{display:flex;flex-wrap:wrap;gap:8px}.legend span{border:1px solid var(--line);padding:4px 8px}.evidence-entry{background:var(--surface);border:1px solid var(--line);padding:10px;margin:8px 0}.download-link{position:absolute;left:-10000px}section[aria-labelledby="strategy-frame"],section[aria-labelledby="decision-summary"],#evidence-risk{margin-top:28px;border-top:1px solid var(--line);padding-top:20px}@media (max-width:760px){main{padding:12px}header{display:block}.strategy-grid,.decision-grid,.evidence-grid,.horizon-grid,.portfolio-grid,.quarter-grid,.metrics{grid-template-columns:1fr}.timeline-row{grid-template-columns:1fr}.tabs{scrollbar-width:thin}.board-scroll{overflow:visible}.roadmap-board{display:block;min-width:0}.board-corner,.board-column-head,.board-row-label{display:none}.board-cell{display:grid;min-height:0;border:0;border-top:1px solid var(--line);padding:12px}.board-cell:empty{display:none}.board-cell:not(:empty)::before{content:attr(data-label);display:block;margin-bottom:2px;color:var(--muted);font-size:.72rem;font-weight:800;text-transform:uppercase}}@media print{body{background:#fff}main{padding:0}.toolbar,.tabs{display:none}.tabpanel[hidden]{display:block}.roadmap-card,.board-card,.evidence-entry{box-shadow:none;break-inside:avoid}.tabpanel{page-break-before:auto}.board-scroll{overflow:visible}.roadmap-board{min-width:0;grid-template-columns:140px repeat(3,1fr)}}`;
}

function releaseTimelineStyles(): string {
  return `
[data-outcome-ref] button{font:inherit;color:var(--blue);background:none;border:0;padding:0;text-align:left;cursor:pointer;text-decoration:underline;text-underline-offset:3px}
.board-card:focus{outline:2px solid var(--blue)}
.active-bets>section:not(:has(article:not([hidden]))),.active-bets:not(:has(article:not([hidden]))),.release-timeline>section:not(:has(.timeline-row:not([hidden]))){display:none}
.bet-switch{display:inline-flex;padding:3px;border-radius:8px;background:#eff3f7;gap:2px}
.bet-switch button{font:inherit;font-size:13px;font-weight:550;color:var(--muted);border:0;border-radius:6px;background:transparent;padding:6px 14px;cursor:pointer}
.bet-switch button[aria-pressed=true]{background:white;color:var(--blue);box-shadow:0 1px 3px #0002}
.bet-blocked{color:var(--amber);font-size:.8rem;margin-left:8px}
.bet-timeline{max-width:1080px;margin-bottom:32px}
.bet-timeline ol{list-style:none;margin:0;padding:0}
.bet-timeline li{display:grid;grid-template-columns:minmax(90px,18%) 1fr;gap:18px;padding:14px 0;border-top:1px solid var(--line)}
.bet-timeline li>div{border-left:2px solid var(--line);padding-left:16px}
.bet-timeline time{font-size:.85rem;font-variant-numeric:tabular-nums}
.bet-timeline time{color:var(--blue);font-weight:600}
.bet-timeline li:has(time)>div{border-color:var(--blue)}
.bet-timeline li:not(:has(time)){grid-template-columns:1fr}
.bet-timeline section:not(:has(li:not([hidden]))){display:none}
.upcoming-bets{max-width:1080px;margin-bottom:32px}
.upcoming-bets:not(:has(li:not([hidden]))){display:none}
.upcoming-bets ol{list-style:none;padding:0;margin:0}
.upcoming-bets li{display:grid;grid-template-columns:72px minmax(0,1fr) minmax(0,1fr);align-items:center;gap:16px;padding:14px 12px;border-bottom:1px solid var(--line)}
.upcoming-bets li:first-child{border-top:1px solid var(--line)}
.bet-rank{font-size:.78rem;color:var(--muted);font-variant-numeric:tabular-nums}
.upcoming-bets .next-bet{background:#f1f7fe;border-left:3px solid var(--blue)}
.next-bet .bet-rank{color:var(--blue);font-weight:700}
.next-bet .bet-rank::after{content:" · Next"}
.upcoming-bets strong{font-size:1rem;font-weight:600}
.bet-outcomes{font-size:.875rem;line-height:1.45}
.bet-label{display:block;font-size:.72rem;font-weight:600;color:var(--muted)}
.bet-outcomes [data-outcome-ref] button{text-decoration:none}
.bet-outcomes [data-outcome-ref] button:hover{text-decoration:underline}
@media(max-width:760px){.upcoming-bets li{grid-template-columns:64px minmax(0,1fr);gap:5px 10px;padding:14px 4px}.bet-outcomes{grid-column:2}.bet-rank{align-self:start}}
.active-bets{max-width:1080px;margin-bottom:28px}
.active-bets>section{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2fr);gap:24px;padding:16px 0;border-top:1px solid var(--line)}
.active-bets article+article{margin-top:12px}
.active-bets h3,.release-outcome{color:var(--blue);font-weight:550;font-size:.9rem}
.release-detail{font-size:.86rem;color:var(--muted);margin-top:4px}
@media(max-width:760px){.active-bets>section{grid-template-columns:1fr;gap:4px}}
.release-timeline{display:grid;gap:30px;max-width:1080px}.release-dated>h3{display:flex;align-items:center;justify-content:space-between;margin:0 0 10px;padding:0 4px;font-size:.72rem;text-transform:uppercase;letter-spacing:.12em;color:var(--muted)}.release-dated>h3 span{display:grid;place-items:center;min-width:24px;height:24px;border-radius:999px;background:rgba(18,24,22,.065)}.release-timeline .timeline{gap:0;padding:8px;border-radius:20px}.release-timeline .timeline-event{position:relative;grid-template-columns:108px 20px minmax(0,1fr);gap:12px;min-height:58px;padding:12px 14px;background:transparent;box-shadow:none}.timeline-event time{color:var(--muted);font-size:.78rem;font-variant-numeric:tabular-nums}.timeline-event strong{font-size:.9rem}.timeline-event::after{content:"";position:absolute;left:131px;top:35px;bottom:-23px;width:2px;background:var(--line)}.timeline-event:last-child::after{display:none}.timeline-dot{position:relative;z-index:1;width:11px;height:11px;border-radius:999px;background:var(--green);box-shadow:0 0 0 5px var(--soft-green)}
@media(max-width:760px){.release-timeline .timeline-event{grid-template-columns:88px 16px minmax(0,1fr);gap:9px;padding:11px 8px}.timeline-event::after{left:103px}.timeline-event strong{font-size:.84rem}.release-timeline{gap:24px}}
`;
}

function deliveryPlanStyles(): string {
  return `
.pattern-delivery-plan{max-width:1280px;overflow-x:auto;padding:7px;border-radius:22px;background:rgba(18,24,22,.045);box-shadow:inset 0 0 0 1px rgba(18,24,22,.035)}.delivery-plan-axis,.delivery-plan-row{display:grid;grid-template-columns:minmax(280px,.9fr) minmax(600px,2.1fr);min-width:920px}.delivery-plan-axis{grid-template-columns:minmax(280px,.9fr) repeat(3,minmax(200px,.7fr));padding:10px 14px;color:var(--muted);font-size:.68rem;font-weight:750;text-transform:uppercase;letter-spacing:.11em}.delivery-plan-axis span:not(:first-child){text-align:center}.delivery-plan-group{margin:0 0 9px;border-radius:16px;background:rgba(252,253,252,.8);box-shadow:inset 0 0 0 1px rgba(18,24,22,.065)}.delivery-plan-group>h3{display:flex;align-items:center;justify-content:space-between;min-width:920px;margin:0;padding:13px 15px 9px;color:var(--muted);font-size:.68rem;font-weight:750;text-transform:uppercase;letter-spacing:.11em}.delivery-plan-group>h3 span{display:grid;place-items:center;min-width:23px;height:23px;border-radius:999px;background:rgba(18,24,22,.06)}.delivery-plan-row{align-items:center;min-height:58px;padding:7px 14px;box-shadow:inset 0 1px rgba(18,24,22,.055)}.delivery-plan-child .delivery-plan-label{padding-left:18px}.delivery-plan-child .delivery-plan-label::before{content:"";position:absolute;left:2px;top:50%;width:8px;height:1px;background:var(--line)}.delivery-plan-label{position:relative;display:grid;gap:3px;padding-right:16px;min-width:0}.delivery-plan-label strong{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.84rem}.delivery-plan-label span{color:var(--muted);font-size:.68rem}.delivery-plan-track{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:center;min-height:38px;border-radius:12px;background:linear-gradient(90deg,transparent calc(33.333% - 1px),var(--line) 33.333%,transparent calc(33.333% + 1px),transparent calc(66.666% - 1px),var(--line) 66.666%,transparent calc(66.666% + 1px))}.delivery-plan-bar{display:block;margin:0 8px;border-radius:999px;padding:8px 12px;overflow:hidden;text-overflow:ellipsis;color:#fff;font-size:.65rem;font-weight:800;text-align:center;text-transform:uppercase;letter-spacing:.08em;background:var(--blue);box-shadow:0 7px 18px rgba(49,95,186,.17);transition:transform 560ms var(--curve),box-shadow 560ms var(--curve)}.delivery-plan-bar:hover{transform:translateY(-2px);box-shadow:0 11px 25px rgba(49,95,186,.24)}.delivery-plan-bar.horizon-now{grid-column:1}.delivery-plan-bar.horizon-next{grid-column:2}.delivery-plan-bar.horizon-later{grid-column:3}.delivery-plan-bar.status-active{background:var(--green);box-shadow:0 7px 18px rgba(8,119,92,.17)}.delivery-plan-bar.status-blocked{background:var(--red)}.delivery-plan-bar.status-completed{background:#66706c}.delivery-plan-bar.status-proposed{background:var(--blue)}
.delivery-plan-axis [contenteditable="true"]{border-radius:5px;cursor:text;outline:0}.delivery-plan-axis [contenteditable="true"]:hover{background:rgba(252,253,252,.72)}.delivery-plan-axis [contenteditable="true"]:focus{background:var(--surface);box-shadow:0 0 0 2px #f0a929}.delivery-plan-group-heading{min-width:920px;padding:13px 15px 10px}.delivery-plan-group-heading h3{display:flex;align-items:center;justify-content:space-between;margin:0;color:var(--muted);font-size:.68rem;font-weight:750;text-transform:uppercase;letter-spacing:.11em}.delivery-plan-group-heading h3 span{display:grid;place-items:center;min-width:23px;height:23px;border-radius:999px;background:rgba(18,24,22,.06)}.delivery-plan-outcomes{margin:4px 0 0;color:var(--text);font-size:.72rem}.delivery-plan-outcomes strong{color:var(--green)}.delivery-plan-outcomes-missing{color:var(--red)}
@media(max-width:760px){.pattern-delivery-plan{margin-inline:-4px}.delivery-plan-axis,.delivery-plan-row{grid-template-columns:minmax(230px,.9fr) minmax(570px,2.1fr);min-width:800px}.delivery-plan-axis{grid-template-columns:minmax(230px,.9fr) repeat(3,190px)}.delivery-plan-group-heading{min-width:800px}.delivery-plan-label strong{font-size:.78rem}}
`;
}

function repositoryStyles(): string {
  return `
:root{--bg:#fff;--surface:#fff;--text:#1f2937;--muted:#536477;--line:#d9e1e9;--blue:#145eb6;--shadow:inset 0 0 0 1px var(--line);--curve:cubic-bezier(.32,.72,0,1)}
body{font-family:"Geist",system-ui,sans-serif;font-size:15px;line-height:1.55;overflow-wrap:anywhere}
main{padding:0 4vw 48px}
.wrap{max-width:1280px}
[data-source-health]+main{padding-top:8px}
#roadmap-views{margin:0}
.tabs{gap:16px;scroll-padding:8px}
.tabs button{cursor:pointer;padding:13px 4px 11px;color:var(--muted);font-size:14px;font-weight:500}
.tabs button:hover{color:var(--blue)}
.tabs button[aria-selected=true]{color:var(--text);font-weight:650;border-color:var(--blue)}
.toolbar{align-items:center;margin:16px 0;gap:10px;font-size:14px}
.toolbar label{display:flex;align-items:center;font-weight:500;font-size:13px;gap:8px}
.toolbar select,.toolbar button,.outcome-actions button{border:0;border-radius:6px;background:#f6f8fa;box-shadow:var(--shadow);cursor:pointer;padding:6px 12px}
#undo-change{margin-left:auto}
.tabpanel{padding:0}
#view-context,#view-decisions{max-width:1060px}
#view-context>section{margin:20px 0 0;padding:0;border:0}
.tabpanel h2,#view-decisions h3{font-size:1.2rem;margin:22px 0 12px;letter-spacing:-.015em}
.progress{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px}
@media(max-width:960px){.progress{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:580px){.progress{grid-template-columns:1fr}}
.progress>div{min-width:0}
.progress h3{display:flex;gap:8px;align-items:center}
.progress ul{padding:0;list-style:none;font-size:.9rem}
.progress li{padding:8px 0;margin:0;box-shadow:inset 0 1px var(--line)}
.progress summary{font-size:.85rem}
.strategy-grid,.decision-grid,.evidence-grid{gap:20px}
.strategy-grid>div,.decision-grid>section,.evidence-grid>section{padding:0 16px 0 0;border:0;min-width:0}
.strategy-grid{background:#f6f8fa;padding:20px;border-radius:8px;box-shadow:var(--shadow)}
.tabpanel h3{font-size:.98rem;margin:0 0 6px}
.tabpanel ul{padding-left:20px;margin:6px 0}
.tabpanel li{margin:6px 0}
.tabpanel p{margin:6px 0}
#view-decisions article,.checks{padding:14px 0;border-top:1px solid var(--line)}
#view-decisions h4{margin:4px 0;font-size:1rem}
#view-decisions .muted{font-size:.84rem;text-transform:capitalize}
.checks{margin-top:22px}
summary{cursor:pointer;color:var(--blue);font-weight:550}
.horizon-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:16px}
.horizon-grid>.lane{min-width:0;border:0;padding:10px;background:#f3f6f9;border-radius:9px;box-shadow:var(--shadow)}
.lane>h3{display:flex;align-items:center;gap:8px;padding:4px 4px 8px}
.lane-count{background:#e2e8ef;border-radius:20px;padding:1px 7px;font-size:.78rem}
.board-card,.roadmap-card{border:0!important;border-radius:7px;padding:16px;background:white;box-shadow:var(--shadow);margin:0 0 8px}
.board-card h4,.roadmap-card h4{margin:2px 0 8px;font-size:1rem;line-height:1.35}
.board-card p,.board-card details,.roadmap-card p{font-size:.88rem}
.board-card footer{flex-wrap:wrap;margin:8px 0;font-size:.78rem}
.board-card code{white-space:normal}
.board-card.status-blocked,.roadmap-card.status-blocked{box-shadow:inset 3px 0 var(--red),var(--shadow)}
.metrics{gap:14px}.metrics div{border:0;border-radius:18px;padding:20px;background:var(--surface);box-shadow:inset 0 0 0 1px rgba(18,24,22,.07),var(--shadow)}.metrics dd{font-size:2.25rem}.portfolio-grid,.quarter-grid{gap:18px}.portfolio-grid>.roadmap-card:nth-child(1){grid-column:span 2}.pattern-delivery-flow{display:grid;gap:16px;max-width:980px}.delivery-group{margin:0;padding:7px;border-radius:22px;background:rgba(18,24,22,.045);box-shadow:inset 0 0 0 1px rgba(18,24,22,.035)}.delivery-group>h3{padding:12px 13px 9px;margin:0;font-weight:750;letter-spacing:.12em}.delivery-stack{gap:7px}.delivery-stack .roadmap-card{margin:0}.table-wrap{overflow:auto;border-radius:20px;padding:6px;background:rgba(18,24,22,.045);box-shadow:inset 0 0 0 1px rgba(18,24,22,.04)}table{border:0;border-radius:15px;overflow:hidden;background:var(--surface)}th,td{border:0;padding:15px 18px;box-shadow:inset 0 -1px rgba(18,24,22,.07)}.marker-path{border:0;padding:4px 0 4px 38px;counter-reset:markers}.marker-path>li{position:relative;list-style:none}.marker-path>li::before{counter-increment:markers;content:counter(markers);position:absolute;left:-38px;top:10px;display:grid;place-items:center;width:25px;height:25px;border-radius:999px;background:var(--text);color:#fff;font-size:.68rem}.timeline{gap:7px;padding:7px;border-radius:22px;background:rgba(18,24,22,.045);box-shadow:inset 0 0 0 1px rgba(18,24,22,.035)}.timeline-row{grid-template-columns:minmax(170px,.8fr) 2.2fr;gap:14px;padding:12px;border-radius:16px;background:var(--surface);box-shadow:inset 0 0 0 1px rgba(18,24,22,.065)}.timeline-bar,.timeline-marker{border:0;border-radius:999px;padding:10px 16px;background:var(--soft-green);box-shadow:inset 0 0 0 1px rgba(8,119,92,.17)}.timeline-marker{background:var(--soft-amber);box-shadow:inset 0 0 0 1px rgba(157,102,0,.18)}
.reveal{opacity:0;transform:translateY(3px)}.reveal.is-visible{opacity:1;transform:translateY(0);transition:opacity 140ms var(--curve),transform 140ms var(--curve)}[hidden]{display:none!important}.board-card[draggable="true"],.roadmap-card[draggable="true"]{cursor:grab}.board-card.is-dragging,.roadmap-card.is-dragging{cursor:grabbing;opacity:.42;transform:scale(.98)}[data-drop-horizon].is-drop-target{box-shadow:inset 0 0 0 2px var(--green),0 14px 34px rgba(8,119,92,.12)}.toolbar .primary-save{background:var(--green);color:#fff;font-weight:750;box-shadow:none}.toolbar .primary-save:hover{background:#075f4a;color:#fff}.toolbar button:disabled{cursor:not-allowed;opacity:.42;transform:none}.save-status{align-self:center;color:var(--muted);font-size:.72rem}.workflow-label{display:inline-flex;border-radius:999px;background:var(--soft-green);padding:4px 9px;color:var(--green);font-size:.64rem;font-weight:800;text-transform:uppercase}.outcome-actions{display:flex;justify-content:flex-end;margin:-8px 0 12px}.outcome-actions button{border:0;border-radius:6px;background:var(--surface);padding:9px 13px;box-shadow:inset 0 0 0 1px var(--line);font:inherit;font-size:.78rem;font-weight:700}.board-card [contenteditable="true"]{border-radius:4px;outline:0}.board-card [contenteditable="true"]:focus{background:rgba(255,255,255,.8);box-shadow:0 0 0 2px #f0a929}.board-card [data-placeholder]:empty::before{content:attr(data-placeholder);color:var(--muted)}
@media(max-width:920px){.horizon-grid{grid-template-columns:1fr}.horizon-grid>.lane{grid-column:auto}.strategy-grid,.decision-grid,.evidence-grid,.portfolio-grid,.quarter-grid,.metrics{grid-template-columns:1fr}.portfolio-grid>.roadmap-card:nth-child(1){grid-column:auto}}
@media(max-width:760px){main{padding:20px 14px 38px}header{padding:10px 2px 24px}.toolbar{align-items:stretch}.toolbar label{display:grid}.toolbar label{flex:1 1 130px}.toolbar select{width:100%}.toolbar button{flex:1 1 auto}.tabs{width:100%;overflow-x:auto}.tabs button{padding:9px 12px}.tabpanel{padding-top:20px}.horizon-grid{gap:14px}.horizon-grid>.lane{padding:6px;border-radius:18px}.board-card,.roadmap-card{border-radius:13px;padding:14px}.board-card::before,.roadmap-card::before{border-radius:13px 0 0 13px}.strategy-grid>div,.decision-grid>section,.evidence-grid>section{padding:0}.timeline-row{grid-template-columns:1fr}.marker-path{padding-left:34px}}
@media(prefers-reduced-motion:reduce){*,*::before,*::after{scroll-behavior:auto!important;transition-duration:.01ms!important;animation-duration:.01ms!important}.reveal{opacity:1;transform:none}}
@media print{body{background:#fff}body::before{display:none}main{padding:0}.toolbar,.tabs{display:none}.tabpanel[hidden]{display:block!important}.reveal{opacity:1;transform:none}.board-card,.roadmap-card,.evidence-entry,.strategy-grid>div,.decision-grid>section,.evidence-grid>section{box-shadow:inset 0 0 0 1px rgba(18,24,22,.12);break-inside:avoid}}
`;
}

function script(revision: number, stateScope?: string): string {
  const scope =
    stateScope === undefined ? null : createHash('sha256').update(stateScope).digest('hex');
  return `(() => {
  const scope = ${JSON.stringify(scope)} || location.pathname;
  const PREFERENCES_KEY = 'rmp-ui-preferences-v3-' + scope;
  const UI_STATE_KEY = 'rmp-ui-draft-v3-' + scope + '-${String(revision)}';
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const betViews = document.querySelectorAll('.bet-switch button');
  betViews.forEach(button => button.addEventListener('click', () => {
    betViews.forEach(view => {
      view.setAttribute('aria-pressed', String(view === button));
      document.getElementById(view.getAttribute('aria-controls')).hidden = view !== button;
    });
  }));
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];
  const statusFilter = document.querySelector('[data-filter="status"]');
  const horizonFilter = document.querySelector('[data-filter="horizon"]');
  const deliveryWindows = [...document.querySelectorAll('[data-delivery-window]')];
  const defaultDeliveryWindows = deliveryWindows.map((entry) => (entry.textContent || '').trim());
  const undoButton = document.getElementById('undo-change');
  const saveButton = document.getElementById('save-roadmap');
  const saveStatus = document.getElementById('save-status');
  let draggedCard = null;
  const readStored = (key) => { try { const value = JSON.parse(localStorage.getItem(key) || '{}'); return value && typeof value === 'object' && !Array.isArray(value) ? value : {}; } catch { return {}; } };
  const readState = () => ({ ...readStored(PREFERENCES_KEY), ...readStored(UI_STATE_KEY) });
  const writeState = (state) => {
    const { tab, status, horizon, ...draft } = state;
    try { localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ tab, status, horizon })); localStorage.setItem(UI_STATE_KEY, JSON.stringify(draft)); } catch {}
  };
  const clearState = () => { try { localStorage.removeItem(UI_STATE_KEY); } catch {} };
  const pushUndo = () => {
    const state = readState();
    const { undoStack, ...snapshot } = state;
    state.undoStack = [...(Array.isArray(undoStack) ? undoStack : []), snapshot].slice(-30);
    writeState(state);
  };
  const updateSaveButton = () => {
    const state = readState();
    const changed = (state.horizonMoves && Object.keys(state.horizonMoves).length > 0) || state.deliveryWindowsChanged === true || (state.itemEdits && Object.keys(state.itemEdits).length > 0) || (Array.isArray(state.newOutcomes) && state.newOutcomes.length > 0);
    undoButton.disabled = !Array.isArray(state.undoStack) || state.undoStack.length === 0;
    saveButton.disabled = !changed;
    saveStatus.textContent = changed ? 'Unsaved changes' : '';
  };
  const initialPanel = tabs.find(tab => tab.getAttribute('aria-selected') === 'true')?.getAttribute('aria-controls') ?? tabs[0]?.getAttribute('aria-controls');
  const showTab = (id, focus = false) => {
    if (!tabs.some((tab) => tab.getAttribute('aria-controls') === id)) id = initialPanel;
    tabs.forEach((tab) => { const active = tab.getAttribute('aria-controls') === id; tab.setAttribute('aria-selected', String(active)); tab.tabIndex = active ? 0 : -1; if (active && focus) tab.focus(); });
    panels.forEach((panel) => { panel.hidden = panel.id !== id; });
    const filterable = ['view-outcome', 'view-release', 'view-delivery'].includes(id);
    document.querySelector('.toolbar').hidden = !filterable && saveButton.disabled && undoButton.disabled && !saveStatus.textContent;
    statusFilter.closest('label').hidden = horizonFilter.closest('label').hidden = !filterable;
    const state = readState(); state.tab = id; writeState(state);
  };
  tabs.forEach((tab, index) => {
    tab.addEventListener('click', () => showTab(tab.getAttribute('aria-controls')));
    tab.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        const move = event.key === 'ArrowRight' ? 1 : -1;
        const next = tabs[(index + move + tabs.length) % tabs.length];
        showTab(next.getAttribute('aria-controls'), true);
      }
    });
  });
  const updateLaneCounts = () => document.querySelectorAll('[data-drop-horizon]').forEach((lane) => {
    const count = lane.querySelectorAll(':scope > [data-item-id]').length;
    const badge = lane.querySelector(':scope > h3 .lane-count');
    if (badge) badge.textContent = String(count);
    const empty = lane.querySelector(':scope > .muted');
    if (empty) empty.hidden = count > 0;
  });
  const bindDraggable = (card) => {
    card.addEventListener('dragstart', (event) => {
      draggedCard = card;
      card.classList.add('is-dragging');
      if (event.dataTransfer) { event.dataTransfer.effectAllowed = 'move'; event.dataTransfer.setData('text/plain', card.dataset.itemId || ''); }
    });
    card.addEventListener('dragend', () => {
      card.classList.remove('is-dragging');
      document.querySelectorAll('[data-drop-horizon]').forEach((lane) => lane.classList.remove('is-drop-target'));
      draggedCard = null;
    });
  };
  document.querySelectorAll('[data-item-id][draggable="true"]').forEach(bindDraggable);
  const editUndoCaptured = new WeakSet();
  const bindEditable = (card) => card.querySelectorAll('[data-edit-field]').forEach((field) => {
    field.addEventListener('focus', () => editUndoCaptured.delete(field));
    field.addEventListener('blur', () => editUndoCaptured.delete(field));
    field.addEventListener('input', () => {
      if (!editUndoCaptured.has(field)) {
        pushUndo();
        editUndoCaptured.add(field);
      }
      const state = readState();
      const id = card.dataset.itemId;
      if (!id) return;
      const title = (card.querySelector('[data-edit-field="title"]')?.textContent || '').trim();
      const description = (card.querySelector('[data-edit-field="description"]')?.textContent || '').trim();
      if (card.dataset.newOutcome === 'true') {
        state.newOutcomes = (state.newOutcomes || []).map((item) => item.id === id ? { ...item, title, description, horizon: card.dataset.horizon } : item);
      } else {
        state.itemEdits = { ...(state.itemEdits || {}), [id]: { title, description } };
      }
      writeState(state);
      updateSaveButton();
    });
  });
  document.querySelectorAll('#view-outcome [data-item-id]').forEach(bindEditable);
  document.getElementById('add-outcome')?.addEventListener('click', () => {
    pushUndo();
    const id = 'out-browser-' + Date.now().toString(36);
    const card = document.createElement('article');
    card.className = 'board-card commitment-planned status-proposed';
    card.draggable = true;
    card.dataset.item = '';
    card.dataset.itemId = id;
    card.dataset.status = 'proposed';
    card.dataset.horizon = 'now';
    card.dataset.newOutcome = 'true';
    card.innerHTML = '<div class="board-card-top"></div><h4 contenteditable="true" data-edit-field="title">New outcome</h4><p contenteditable="true" data-edit-field="description" data-placeholder="Describe the outcome"></p><footer><span>medium confidence</span><code>' + id + '</code></footer>';
    const lane = document.querySelector('#view-outcome [data-drop-horizon="now"]');
    if (!lane) return;
    lane.appendChild(card);
    bindDraggable(card);
    bindEditable(card);
    const state = readState();
    state.newOutcomes = [...(state.newOutcomes || []), { id, title: 'New outcome', description: '', horizon: 'now' }];
    writeState(state);
    updateLaneCounts();
    updateSaveButton();
    card.querySelector('[data-edit-field="title"]')?.focus();
  });
  document.querySelectorAll('[data-drop-horizon]').forEach((lane) => {
    lane.addEventListener('dragover', (event) => { if (draggedCard) { event.preventDefault(); lane.classList.add('is-drop-target'); if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'; } });
    lane.addEventListener('dragleave', () => lane.classList.remove('is-drop-target'));
    lane.addEventListener('drop', (event) => {
      event.preventDefault();
      lane.classList.remove('is-drop-target');
      if (!draggedCard) return;
      const horizon = lane.dataset.dropHorizon;
      const itemId = draggedCard.dataset.itemId;
      if (!horizon || !itemId) return;
      if (draggedCard.dataset.horizon === horizon) return;
      pushUndo();
      document.querySelectorAll('[data-item-id="' + CSS.escape(itemId) + '"]').forEach((card) => {
        const panel = card.closest('[role="tabpanel"]');
        const destination = panel && panel.querySelector('[data-drop-horizon="' + CSS.escape(horizon) + '"]');
        if (destination) { destination.appendChild(card); card.dataset.horizon = horizon; }
      });
      const nextState = readState();
      nextState.horizonMoves = { ...(nextState.horizonMoves || {}), [itemId]: horizon };
      writeState(nextState);
      updateSaveButton();
      updateLaneCounts();
      applyFilters();
    });
  });
  const applyFilters = () => {
    document.querySelectorAll('[data-item]:not([data-status="relationship"])').forEach((item) => {
      const statusMatches = statusFilter.value === 'all' || item.dataset.status === statusFilter.value;
      const horizonMatches = horizonFilter.value === 'all' || item.dataset.horizon === horizonFilter.value;
      item.hidden = !(statusMatches && horizonMatches);
    });
    document.querySelectorAll('.release-timeline>section').forEach(section=>{
      const count=section.querySelector('h3 span');
      if(count) count.textContent=String(section.querySelectorAll('.timeline-row:not([hidden])').length);
    });
    writeState({ ...readState(), tab: document.querySelector('[role="tab"][aria-selected="true"]').getAttribute('aria-controls'), status: statusFilter.value, horizon: horizonFilter.value });
  };
  document.querySelectorAll('[data-outcome-ref]').forEach(ref => {
    const card = document.querySelector('#view-outcome [data-item-id="' + CSS.escape(ref.dataset.outcomeRef) + '"]');
    if (!card || !tabs.some(tab=>tab.id==='tab-outcome')) return;
    const button = document.createElement('button');
    button.type='button';
    button.textContent=ref.textContent;
    ref.replaceChildren(button);
    button.addEventListener('click',()=>{
      if (card.hidden) {
        statusFilter.value=horizonFilter.value='all';
        applyFilters();
      }
      showTab('view-outcome');
      card.tabIndex=-1;
      card.focus();
    });
  });
  statusFilter.addEventListener('change', applyFilters);
  horizonFilter.addEventListener('change', applyFilters);
  deliveryWindows.forEach((label, index) => {
    label.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); label.blur(); } });
    label.addEventListener('blur', () => {
      const value = (label.textContent || '').trim().slice(0, 40) || defaultDeliveryWindows[index];
      const currentWindows = readState().deliveryWindows || defaultDeliveryWindows;
      if (value === currentWindows[index]) return;
      pushUndo();
      label.textContent = value;
      const nextState = readState();
      nextState.deliveryWindows = deliveryWindows.map((entry, windowIndex) => (entry.textContent || '').trim() || defaultDeliveryWindows[windowIndex]);
      nextState.deliveryWindowsChanged = true;
      writeState(nextState);
      updateSaveButton();
    });
  });
  undoButton.addEventListener('click', () => {
    const state = readState();
    const stack = Array.isArray(state.undoStack) ? [...state.undoStack] : [];
    const previous = stack.pop();
    if (!previous || typeof previous !== 'object') return;
    writeState({ ...previous, undoStack: stack });
    location.reload();
  });
  const saveDraft = async (draft) => {
    saveButton.disabled = true;
    saveStatus.textContent = 'Saving...';
    try {
      const response = await fetch('/api/save', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ roadmapRevision: ${String(revision)}, horizonMoves: draft.horizonMoves || {}, ...(defaultDeliveryWindows.length === 3 ? { deliveryWindows: draft.deliveryWindows || defaultDeliveryWindows } : {}), itemEdits: draft.itemEdits || {}, newOutcomes: draft.newOutcomes || [] }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || 'Save failed');
      clearState();
      history.replaceState(null, '', location.pathname);
      location.reload();
    } catch (error) {
      saveStatus.textContent = error instanceof Error ? error.message : 'Save failed';
      saveButton.disabled = false;
    }
  };
  saveButton.addEventListener('click', async () => {
    const draft = readState();
    if (location.protocol === 'file:') {
      saveStatus.textContent = 'Saving...';
      location.href = 'http://127.0.0.1:4177/#rmp-save=' + encodeURIComponent(JSON.stringify({ horizonMoves: draft.horizonMoves || {}, ...(defaultDeliveryWindows.length === 3 ? { deliveryWindows: draft.deliveryWindows || defaultDeliveryWindows } : {}), itemEdits: draft.itemEdits || {}, newOutcomes: draft.newOutcomes || [] }));
      return;
    }
    await saveDraft(draft);
  });
  const state = readState();
  if (typeof state.status === 'string') statusFilter.value = state.status;
  if (typeof state.horizon === 'string') horizonFilter.value = state.horizon;
  if (Array.isArray(state.deliveryWindows)) deliveryWindows.forEach((label, index) => { if (typeof state.deliveryWindows[index] === 'string' && state.deliveryWindows[index].trim()) label.textContent = state.deliveryWindows[index].slice(0, 40); });
  if (state.itemEdits && typeof state.itemEdits === 'object') Object.entries(state.itemEdits).forEach(([itemId, edit]) => {
    const card = document.querySelector('#view-outcome [data-item-id="' + CSS.escape(itemId) + '"]');
    if (!card || !edit || typeof edit !== 'object') return;
    if (typeof edit.title === 'string') card.querySelector('[data-edit-field="title"]').textContent = edit.title;
    if (typeof edit.description === 'string') card.querySelector('[data-edit-field="description"]').textContent = edit.description;
  });
  if (Array.isArray(state.newOutcomes)) state.newOutcomes.forEach((item) => {
    if (!item || typeof item.id !== 'string' || document.querySelector('[data-item-id="' + CSS.escape(item.id) + '"]')) return;
    const card = document.createElement('article');
    card.className = 'board-card commitment-planned status-proposed';
    card.draggable = true;
    card.dataset.itemId = item.id;
    card.dataset.status = 'proposed';
    card.dataset.horizon = item.horizon || 'now';
    card.dataset.newOutcome = 'true';
    card.innerHTML = '<div class="board-card-top"></div><h4 contenteditable="true" data-edit-field="title"></h4><p contenteditable="true" data-edit-field="description" data-placeholder="Describe the outcome"></p><footer><span>medium confidence</span><code>' + item.id + '</code></footer>';
    card.querySelector('[data-edit-field="title"]').textContent = item.title || 'New outcome';
    card.querySelector('[data-edit-field="description"]').textContent = item.description || '';
    const lane = document.querySelector('#view-outcome [data-drop-horizon="' + CSS.escape(item.horizon || 'now') + '"]');
    if (lane) { lane.appendChild(card); bindDraggable(card); bindEditable(card); }
  });
  if (state.horizonMoves && typeof state.horizonMoves === 'object') Object.entries(state.horizonMoves).forEach(([itemId, horizon]) => {
    document.querySelectorAll('[data-item-id="' + CSS.escape(itemId) + '"]').forEach((card) => {
      const panel = card.closest('[role="tabpanel"]');
      const lane = panel && panel.querySelector('[data-drop-horizon="' + CSS.escape(String(horizon)) + '"]');
      if (lane) { lane.appendChild(card); card.dataset.horizon = String(horizon); }
    });
  });
  updateLaneCounts();
  updateSaveButton();
  if (location.protocol !== 'file:' && location.hash.startsWith('#rmp-save=')) {
    try { saveDraft(JSON.parse(decodeURIComponent(location.hash.slice(10)))); }
    catch { saveStatus.textContent = 'Could not read the saved draft'; }
  }
  showTab(typeof state.tab === 'string' ? state.tab : 'view-overview');
  applyFilters();
  const reveals = [...document.querySelectorAll('.board-card, .roadmap-card, .strategy-grid > div, .decision-grid > section, .evidence-grid > section')];
  reveals.forEach((element) => element.classList.add('reveal'));
  if ('IntersectionObserver' in window && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const observer = new IntersectionObserver((entries) => entries.forEach((entry) => { if (entry.isIntersecting) { entry.target.classList.add('is-visible'); observer.unobserve(entry.target); } }), { threshold: 0.08 });
    reveals.forEach((element) => observer.observe(element));
  } else reveals.forEach((element) => element.classList.add('is-visible'));
  requestAnimationFrame(() => requestAnimationFrame(() => reveals.forEach((element) => element.classList.add('is-visible'))));
})();`;
}

export function renderHtml(roadmap: Roadmap, options: HtmlRenderOptions = {}): string {
  const model = buildRoadmapViewModel(roadmap);
  const selected = options.format ?? model.format.selected;
  const frame = strategyFrame(roadmap);
  const findings = [...assessRoadmap(roadmap), ...(options.portfolio?.findings ?? [])];
  const qualityContent = `<details class="checks"><summary>Roadmap checks (${String(findings.length)})</summary>${list(
    findings.map(
      (finding) => `${finding.itemId === undefined ? '' : finding.itemId + ': '}${finding.message}`,
    ),
    'No quality gaps detected.',
  )}</details>`;
  const portfolioContent =
    options.portfolio === undefined
      ? ''
      : `<section><h3>Child roadmaps</h3><p>Independent snapshots; parent priorities remain authoritative.</p>${options.portfolio.children
          .map((child) => {
            const href = child.state === 'available' ? childRoadmapLink(child.path) : undefined;
            return `<section><h4>${href === undefined ? escapeHtml(child.title ?? child.id) : `<a href="${escapeHtml(href)}">${escapeHtml(child.title ?? child.id)}</a>`}</h4><p>${escapeHtml(child.state)} · revision ${child.revision === undefined ? 'unknown' : String(child.revision)} · source ${escapeHtml(child.path)}${child.sourceHash === undefined ? '' : ` · snapshot ${escapeHtml(child.sourceHash)}`}</p>${list(
              child.items.map(
                (item) =>
                  `${item.title}: child ${item.status} / ${item.horizon}; parent ${item.parentStatus} / ${item.parentHorizon}; evidence ${item.evidenceIds.length === 0 ? 'unknown' : item.evidenceIds.join(', ')}`,
              ),
              'No mapped items available.',
            )}</section>`;
          })
          .join('')}</section>`;
  const summary = workSummary(model, roadmap, options.history);
  const { groups, changes, ranks } = summary;
  const progress = `<section class="progress">${groups
    .map(({ label, items }) => {
      const titles = items.map((item) => item.title);
      const visible = Math.max(3, items.filter((item) => ranks.has(item.id)).length);
      const more = titles.slice(visible);
      return `<div><h3>${label} <span class="lane-count">${String(items.length)}</span></h3>${list(titles.slice(0, visible), 'None')}${more.length ? `<details><summary>${String(more.length)} more</summary>${list(more, '')}</details>` : ''}</div>`;
    })
    .join(
      '',
    )}</section>${changes.length ? `<details class="checks"><summary>Work history (${String(changes.length)})</summary>${list(changes, '')}</details>` : ''}`;
  const choices = directionalDecisions(roadmap)
    .map(
      ({ label, choice, why }) =>
        `<article><span class="muted">${escapeHtml(label)}</span><h4>${escapeHtml(choice)}</h4>${why ? '<p>' + escapeHtml(why) + '</p>' : ''}</article>`,
    )
    .join('');
  const separateLog = options.views?.order?.includes('decisions');
  const decisionLog =
    [
      choices ? `<section><h3>Decisions</h3>${choices}</section>` : '',
      optionalListSection('Assumptions', frame.assumptions),
      optionalListSection('Open questions', frame.openQuestions),
    ].join('') || '<p>No decisions or assumptions yet.</p>';
  const decisionSections = [
    optionalListSection('Next actions', frame.nextActions),
    optionalListSection('Deferred', frame.deferrals),
    separateLog ? '' : optionalListSection('Open questions', frame.openQuestions),
  ].join('');
  const measures = roadmap.items.flatMap((item: RoadmapItem) => measureLabel(item) ?? []);
  const projectContextSections = [
    optionalListSection('Measures', measures),
    optionalListSection('Risks', frame.risks),
    separateLog ? '' : optionalListSection('Assumptions', frame.assumptions),
  ].join('');
  const suggestions = [
    ...notionReviews(roadmap, options.showNotionReviews ?? false).values(),
  ].flatMap((s) =>
    s
      ? [
          `<li>${escapeHtml(s.text)} <a href="${escapeHtml(s.href)}" rel="noreferrer">Source</a></li>`,
        ]
      : [],
  );
  const reviews = suggestions.length
    ? `<section aria-labelledby="notion-reviews"><h2 id="notion-reviews">Notion suggestions</h2><ul>${suggestions.join('')}</ul></section>`
    : '';
  const contextContent = `${progress}<section aria-labelledby="strategy-frame"><h2 id="strategy-frame">Project context</h2><div class="strategy-grid"><div><h3>Goal</h3><p>${escapeHtml(frame.anchor)}</p></div><div><h3>Current state</h3><p>${escapeHtml(frame.baseline)}</p></div></div></section>${decisionSections === '' ? '' : `<section aria-labelledby="decision-summary"><h2 id="decision-summary">Priorities</h2><div class="decision-grid">${decisionSections}</div></section>`}${projectContextSections === '' ? '' : `<section id="evidence-risk" aria-labelledby="evidence-risk-heading"><h2 id="evidence-risk-heading">Measures and risks</h2><div class="evidence-grid">${projectContextSections}</div></section>`}`;
  const labels: Record<RoadmapView, string> = {
    context: 'Context',
    outcome: 'Outcomes',
    delivery: 'Delivery',
    release: 'Bets and releases',
    dependency: 'Dependencies',
    evidence: 'Evidence / history',
    decisions: 'Decisions',
  };
  const order: readonly RoadmapView[] =
    options.views?.order ??
    (['context', 'outcome', 'delivery', 'release', 'dependency', 'evidence'] as const);
  const tabs = order.map((key) => {
    const view = key === 'evidence' ? 'history' : key;
    return [
      view,
      escapeHtml(options.views?.labels?.[key]?.trim() || labels[key]),
      'view-' + view,
    ] as const;
  });
  const configured = options.defaultView ?? options.views?.default ?? 'context';
  const initial = order.includes(configured) ? configured : order[0];
  if (!initial) throw new Error('At least one roadmap view is required.');
  const defaultView = initial === 'evidence' ? 'history' : initial;
  const defaultPanelId = `view-${defaultView}`;
  const panels = tabs
    .map(([view, label, id]) => {
      const projection =
        view === 'context' || view === 'decisions' ? model.views.overview : model.views[view];
      let content: string;
      if (view === 'context')
        content = reviews + contextContent + qualityContent + portfolioContent;
      else if (view === 'decisions') content = decisionLog;
      else if (view === 'dependency') content = relationshipList(roadmap);
      else if (view === 'history') content = evidenceList(roadmap);
      else if (view === 'outcome')
        content = `<div class="pattern pattern-outcome-lanes" data-pattern="outcome-lanes">${outcomeLanes(projection.items, workflowStage(roadmap), roadmap)}</div>`;
      else if (view === 'release') {
        content = pattern('gantt-release', projection, releasePlan(model, roadmap, summary), view);
      } else
        content = `<div class="pattern pattern-delivery-plan" data-pattern="delivery-plan">${deliveryPlan(projection, roadmap)}</div>`;
      return `<section id="${id}" class="tabpanel" role="tabpanel" aria-labelledby="tab-${view}"${view === defaultView ? '' : ' hidden'}><h3>${label}</h3>${content}</section>`;
    })
    .join('');
  const embeddedData = JSON.stringify({ revision: roadmap.revision, format: selected }).replaceAll(
    '<',
    '\\u003c',
  );

  return `<!doctype html>
<html lang="en" data-revision="${String(roadmap.revision)}">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="color-scheme" content="light"><title>${escapeHtml(roadmap.title)}</title><style>${styles()}${repositoryStyles()}${releaseTimelineStyles()}${deliveryPlanStyles()}</style></head>
<body><main><div class="wrap">
  <section id="roadmap-views" aria-label="Roadmap"><div class="tabs" role="tablist" aria-label="Roadmap views">${tabs.map(([view, label, id]) => `<button id="tab-${view}" type="button" role="tab" aria-controls="${id}" aria-selected="${String(view === defaultView)}" tabindex="${view === defaultView ? '0' : '-1'}">${label}</button>`).join('')}</div><div class="toolbar"><label>Status<select aria-label="Filter by status" data-filter="status"><option value="all">All statuses</option><option value="active">Active</option><option value="blocked">Blocked</option><option value="completed">Completed</option><option value="proposed">Proposed</option></select></label><label>Horizon<select aria-label="Filter by horizon" data-filter="horizon"><option value="all">All horizons</option><option value="now">Now</option><option value="next">Near</option><option value="later">Next</option></select></label><button id="undo-change" type="button" aria-label="Undo last change" disabled>Undo</button><button id="save-roadmap" class="primary-save" type="button" disabled>Save roadmap</button><span id="save-status" class="save-status" role="status"></span></div>${panels}</section>
</div></main><script type="application/json" id="roadmap-data">${embeddedData}</script><script>${script(roadmap.revision, options.stateScope).replaceAll('view-overview', defaultPanelId)}</script></body></html>\n`;
}
