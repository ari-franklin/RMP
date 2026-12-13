import { notionSuggestion } from '../core/notion-review.js';
import { selectFormat, type FormatSelection, type FormatSelectionInput } from '../formats/index.js';
import { itemEvidenceIds } from '../quality/assess.js';
import type {
  Evidence,
  Recommendation,
  Relationship,
  Roadmap,
  RoadmapItem,
  TransitionReceipt,
} from '../types/index.js';

export interface ProjectedItem extends RoadmapItem {
  scheduleLabel?: string;
}

export interface RoadmapProjection {
  revision: number;
  items: ProjectedItem[];
  relationships: Relationship[];
  evidence: Evidence[];
  recommendations: Recommendation[];
}

export interface RoadmapViewModel {
  title: string;
  schemaVersion: string;
  revision: number;
  format: FormatSelection;
  views: {
    overview: RoadmapProjection;
    outcome: RoadmapProjection;
    delivery: RoadmapProjection;
    release: RoadmapProjection;
    dependency: RoadmapProjection;
    history: RoadmapProjection;
  };
  validationNeeds: string[];
}

const horizonOrder = { now: 0, next: 1, later: 2 } as const;
const kindOrder = { outcome: 0, deliverable: 1, milestone: 2, release: 3 } as const;

function stableItems(items: RoadmapItem[]): RoadmapItem[] {
  return [...items].sort(
    (left, right) =>
      horizonOrder[left.horizon] - horizonOrder[right.horizon] ||
      kindOrder[left.kind] - kindOrder[right.kind] ||
      left.id.localeCompare(right.id),
  );
}

function scheduleLabel(item: RoadmapItem): string | undefined {
  if (item.schedule === undefined || item.schedule.precision === 'none') return undefined;
  if (
    item.schedule.precision === 'exact' &&
    item.commitment === 'committed' &&
    item.schedule.evidenceIds.length > 0
  ) {
    const label = item.status === 'completed' ? 'Published' : 'Committed';
    return `${label}: ${item.schedule.date ?? 'date unavailable'}`;
  }
  if (item.schedule.precision === 'window') {
    return `Forecast: ${item.schedule.earliest ?? '?'} to ${item.schedule.latest ?? '?'}`;
  }
  return `Forecast: ${item.schedule.date ?? 'date unavailable'}`;
}

function projection(roadmap: Roadmap, items: RoadmapItem[]): RoadmapProjection {
  return {
    revision: roadmap.revision,
    items: stableItems(items).map((entry) => {
      const label = scheduleLabel(entry);
      return label === undefined ? { ...entry } : { ...entry, scheduleLabel: label };
    }),
    relationships: [...roadmap.relationships].sort((a, b) =>
      `${a.from}:${a.to}`.localeCompare(`${b.from}:${b.to}`),
    ),
    evidence: [...roadmap.evidence].sort((a, b) => a.id.localeCompare(b.id)),
    recommendations: [...roadmap.recommendations].sort((a, b) => a.id.localeCompare(b.id)),
  };
}

export function buildRoadmapViewModel(roadmap: Roadmap): RoadmapViewModel {
  const releases = roadmap.items.filter((entry) => entry.kind === 'release');
  const hasMeasuredOutcomes = roadmap.items.some(
    (entry) => entry.kind === 'outcome' && entry.signal !== undefined,
  );
  const hasMilestones = roadmap.items.some((entry) => entry.kind === 'milestone');
  const useCase =
    releases.length > 0
      ? 'release'
      : hasMeasuredOutcomes
        ? 'outcomes'
        : hasMilestones
          ? 'milestones'
          : 'delivery';
  const frame = roadmap.extensions['rmp/decision'] ?? {};
  const choose = <T extends string>(value: unknown, choices: readonly T[], fallback: T): T =>
    typeof value === 'string' && choices.includes(value as T) ? (value as T) : fallback;
  const format = selectFormat({
    audience: choose<FormatSelectionInput['audience']>(
      frame.audience,
      ['team', 'leadership', 'executive'],
      'team',
    ),
    horizon: choose<FormatSelectionInput['horizon']>(
      frame.horizon,
      ['near-term', 'annual', 'multi-year'],
      'near-term',
    ),
    decision: choose<FormatSelectionInput['decision']>(
      frame.decision,
      ['measure-outcomes', 'sequence-work', 'choose-strategy', 'allocate-investment'],
      'sequence-work',
    ),
    useCase,
    evidenceStrength: roadmap.evidence.length > 0 ? 'medium' : 'low',
    commitment: releases.some((entry) => entry.commitment === 'committed')
      ? 'committed'
      : 'planned',
    uncertainty: releases.every((entry) => entry.confidence === 'high') ? 'low' : 'medium',
    dependencyCount: roadmap.relationships.filter((entry) => entry.type === 'dependsOn').length,
    schedulePrecision: releases.some((entry) => entry.schedule?.precision === 'exact')
      ? 'exact'
      : 'none',
    hasMeasuredOutcomes,
    hasExplicitAlternatives: false,
    hasObservableMilestones: hasMilestones,
    hasDiscoveryLineage: false,
    hasPortfolioAllocations: false,
    hasPlanningWindows: releases.some((entry) => entry.schedule?.precision === 'window'),
    hasCrossTeamScope: false,
    hasDatedScope: releases.some((entry) => entry.schedule?.precision === 'exact'),
  });
  const outcomes = roadmap.items.filter((entry) => entry.kind === 'outcome');
  const outcomeIds = new Set(outcomes.map((entry) => entry.id));
  const outcomeWork = outcomes;
  const delivery = roadmap.items.filter(
    (entry) => entry.kind === 'deliverable' || entry.kind === 'milestone',
  );
  const deliveryIds = new Set(delivery.map((entry) => entry.id));
  const deliveryView = projection(roadmap, delivery);
  deliveryView.relationships = roadmap.relationships.filter(
    (entry) =>
      deliveryIds.has(entry.from) &&
      (deliveryIds.has(entry.to) || (entry.type === 'supports' && outcomeIds.has(entry.to))),
  );
  const all = projection(roadmap, roadmap.items);
  return {
    title: roadmap.title,
    schemaVersion: roadmap.schemaVersion,
    revision: roadmap.revision,
    format,
    views: {
      overview: all,
      outcome: projection(roadmap, outcomeWork),
      delivery: deliveryView,
      release: projection(roadmap, releases),
      dependency: { ...all, items: [] },
      history: { ...all, items: [], relationships: [] },
    },
    validationNeeds: format.missingInputs,
  };
}

/** Derived explanations never alter canonical statuses or outcome authority. */
export function measureLabel(item: RoadmapItem): string | undefined {
  const signal = item.signal;
  if (
    !signal ||
    (signal.metric === 'success measure' && signal.target === 1 && signal.unit === 'target')
  )
    return undefined;
  return `${signal.metric}: target ${String(signal.target)} ${signal.unit}`;
}

export function outcomeDetails(item: RoadmapItem, roadmap: Roadmap): string[] {
  const baseline = item.extensions['rmp/quality']?.baseline;
  const latest = [...(item.measurements ?? [])].sort((a, b) =>
    b.observedAt.localeCompare(a.observedAt),
  )[0];
  const evidence = itemEvidenceIds(item, roadmap).map((id) => {
    const entry = roadmap.evidence.find((candidate) => candidate.id === id);
    return entry === undefined
      ? `${id} (reference unavailable)`
      : `${id}: ${entry.summary} (${entry.sourceRef})`;
  });
  const achieved =
    item.status === 'completed' &&
    latest?.successful === true &&
    latest.evidenceIds.some((id) =>
      roadmap.evidence.some((entry) => entry.id === id && entry.class === 'observedOutcome'),
    );
  const measure = measureLabel(item);
  return [
    ...(measure ? [measure] : []),
    ...(typeof baseline === 'number' ? [`Baseline: ${String(baseline)}`] : []),
    ...(latest ? [`Latest measurement: ${String(latest.value)} (${latest.observedAt})`] : []),
    ...(item.status === 'completed'
      ? [
          achieved
            ? 'Measurements confirm the target was met.'
            : 'Marked complete. Measurements haven’t confirmed the target was met.',
        ]
      : []),
    ...evidence.map((entry) => `Evidence: ${entry}`),
    ...roadmap.relationships
      .filter((entry) => entry.type === 'supports' && entry.to === item.id)
      .map((entry) => {
        const source = roadmap.items.find((candidate) => candidate.id === entry.from);
        const ids = source ? itemEvidenceIds(source, roadmap) : [];
        return `Supporting work: ${source?.title ?? entry.from} (${source?.status ?? 'unknown'}).${entry.expectedImpact ? ' Expected impact: ' + entry.expectedImpact : ''}${ids.length ? ' Evidence: ' + ids.join(', ') : ''}`;
      }),
  ];
}

export function childRoadmapLink(path: string): string | undefined {
  const segments = path.split('/');
  if (
    !path ||
    path.startsWith('/') ||
    segments.some(
      (part) => part === '..' || part === '.' || !part || !/^[a-zA-Z0-9_ .-]+$/.test(part),
    )
  )
    return undefined;
  return `../${segments.map(encodeURIComponent).join('/')}/.roadmap/roadmap.html`;
}

export function directionalDecisions(roadmap: Roadmap) {
  const entries = roadmap.extensions['rmp/decision']?.decisions;
  if (!Array.isArray(entries)) return [];
  return entries.flatMap((entry: unknown) => {
    if (!entry || typeof entry !== 'object') return [];
    const { area, choice, reason, recommendationId } = entry as Record<string, unknown>;
    if (area !== 'product' && area !== 'design' && area !== 'engineering') return [];
    if (typeof choice !== 'string' || !choice.trim()) return [];
    const recommendation = roadmap.recommendations.find((r) => r.id === recommendationId);
    if (
      recommendationId !== undefined &&
      recommendation?.status !== 'accepted' &&
      recommendation?.status !== 'rejected'
    )
      return [];
    const why = typeof reason === 'string' && reason.trim() ? reason : recommendation?.rationale;
    const item = roadmap.items.find((i) => i.id === recommendation?.itemId);
    return [
      {
        label: [area, recommendation?.status, item?.title].filter(Boolean).join(' · '),
        choice,
        why,
      },
    ];
  });
}

export function workSummary(
  model: RoadmapViewModel,
  roadmap: Roadmap,
  history: readonly TransitionReceipt[] = [],
) {
  const delivery = model.views.delivery.items;
  const work = delivery.some((i) => i.kind === 'deliverable')
    ? delivery.filter((i) => i.kind === 'deliverable')
    : delivery;
  const order =
    roadmap.extensions['rmp/strategy']?.betOrder ?? roadmap.extensions.strategy?.betOrder;
  const ranks = new Map<string, number>();
  if (Array.isArray(order)) {
    order.forEach((id: unknown, index) => {
      if (typeof id === 'string' && !ranks.has(id)) ranks.set(id, index);
    });
  }
  const rank = (item: ProjectedItem) => ranks.get(item.id) ?? Number.MAX_SAFE_INTEGER;
  const added = new Map(
    roadmap.items.map((item, index) => {
      const stamp = item.extensions['rmp/planning']?.addedAt;
      const time = typeof stamp === 'string' ? Date.parse(stamp) : NaN;
      return [item.id, { time: Number.isFinite(time) ? time : Number.NEGATIVE_INFINITY, index }];
    }),
  );
  const prioritized = [...work].sort((a, b) => {
    const left = added.get(a.id),
      right = added.get(b.id);
    return (
      rank(a) - rank(b) ||
      (right?.time ?? -Infinity) - (left?.time ?? -Infinity) ||
      (left?.index ?? 0) - (right?.index ?? 0)
    );
  });
  const upcoming = prioritized.filter((i) => i.status === 'proposed' && i.horizon !== 'later');
  const groups = [
    { label: 'Completed', items: work.filter((i) => i.status === 'completed') },
    { label: 'In progress', items: prioritized.filter((i) => i.status === 'active') },
    {
      label: 'Up next',
      items: upcoming,
    },
    { label: 'Blocked', items: work.filter((i) => i.status === 'blocked') },
  ];
  const names = new Map(roadmap.items.map((i) => [i.id, i.title]));
  const changes = [...history]
    .reverse()
    .map(
      (r) =>
        `${r.timestamp.slice(0, 10)} · ${names.get(r.itemId) ?? r.itemId} · ${r.previousStatus} → ${r.newStatus}`,
    );
  return { groups, changes, ranks, prioritized };
}

export const horizonLabels = { now: 'Now', next: 'Near', later: 'Next' } as const;

// Keep historical phase names in the roadmap and other views.
function releaseItem(item: ProjectedItem): ProjectedItem {
  const phase = item.extensions['rmp/phase']?.number;
  if (typeof phase !== 'number') return item;
  const prefix = `Phase ${String(phase)}:`;
  if (!item.title.startsWith(prefix)) return item;
  const title = item.title.slice(prefix.length).trim();
  return title ? { ...item, title } : item;
}

export function releaseStatus(item: ProjectedItem): string {
  return item.status === 'proposed' || item.status === 'completed' ? '' : item.status;
}

// Only follow explicit release scope and ownership. A prerequisite release
// can support a different outcome, so never traverse its dependencies.
export function releasePlan(
  model: RoadmapViewModel,
  roadmap: Roadmap,
  summary = workSummary(model, roadmap),
) {
  const links = roadmap.relationships;
  const work = model.views.delivery.items.map(releaseItem);
  const bets = work.filter((i) => i.kind === 'deliverable');
  const milestones = work.filter((i) => i.kind === 'milestone');
  const outcomes = model.views.outcome.items;
  const supports = (ids: Set<string>) =>
    outcomes.filter((o) =>
      links.some((l) => l.type === 'supports' && ids.has(l.from) && l.to === o.id),
    );
  const upcoming = summary.prioritized
    .filter(
      (bet) =>
        bet.kind === 'deliverable' && (bet.status === 'proposed' || bet.status === 'blocked'),
    )
    .map((bet, index) => ({
      bet: releaseItem(bet),
      rank: summary.ranks.has(bet.id) ? index + 1 : null,
      outcomes: supports(new Set([bet.id])),
    }));
  const active = bets
    .filter((b) => b.status === 'active')
    .map((bet) => ({
      bet,
      outcomes: supports(new Set([bet.id])),
      checkpoints: milestones.filter(
        (m) =>
          (m.status === 'active' || m.status === 'blocked') &&
          links.some((l) => l.type === 'delivers' && l.from === m.id && l.to === bet.id),
      ),
    }));
  const timeline = [...upcoming, ...active]
    .map(({ bet, outcomes }) => {
      const end =
        bet.schedule?.precision === 'window'
          ? bet.schedule.latest
          : bet.schedule?.precision === 'exact'
            ? bet.schedule.date
            : undefined;
      return { bet, outcomes, end };
    })
    .sort((a, b) => (a.end ?? '9999-99-99').localeCompare(b.end ?? '9999-99-99'));
  const releases = model.views.release.items
    .filter((i) => i.status === 'completed')
    .map((release) => {
      const scope = new Set<string>([release.id]);
      for (const link of links) {
        if (link.type === 'dependsOn' && link.from === release.id) scope.add(link.to);
        if ((link.type === 'gates' || link.type === 'delivers') && link.to === release.id)
          scope.add(link.from);
      }
      const checkpoints = milestones.filter((m) => scope.has(m.id));
      for (const link of links) {
        if (link.type === 'delivers' && checkpoints.some((m) => m.id === link.from))
          scope.add(link.to);
      }
      const related = bets.filter((b) => scope.has(b.id));
      const ids = new Set([
        release.id,
        ...checkpoints.map((m) => m.id),
        ...related.map((b) => b.id),
      ]);
      const published =
        release.schedule?.precision === 'exact' && release.schedule.evidenceIds.length
          ? release.schedule.date
          : undefined;
      return {
        release: releaseItem(release),
        published,
        outcomes: supports(ids),
        bets: related,
        checkpoints,
      };
    })
    .sort((a, b) => (b.published ?? '').localeCompare(a.published ?? ''));
  return { active, releases, upcoming, timeline };
}

/** A disconnected or mismatched source keeps its history but has no current suggestions. */
export function notionReviews(roadmap: Roadmap, enabled: boolean) {
  const facts = new Map(
    roadmap.evidence.filter((e) => e.source === 'notion-source').map((e) => [e.id, e]),
  );
  const titles = new Map(roadmap.items.map((i) => [i.id, i.title]));
  const reviews = new Map<string, { text: string; href: string } | undefined>();
  for (const rec of roadmap.recommendations) {
    if (rec.status !== 'open' || rec.supportingEvidenceIds.length !== 1) continue;
    const fact = facts.get(rec.supportingEvidenceIds[0] ?? '');
    if (!fact || notionSuggestion(rec.itemId, rec.proposedStatus, fact).id !== rec.id) continue;
    const title = titles.get(rec.itemId);
    const valid =
      enabled && title && /^https:\/\/www\.notion\.so\/[a-f0-9]{32}$/.test(fact.sourceRef);
    reviews.set(
      rec.id,
      valid
        ? {
            text: `${title} — Notion suggests ${rec.proposedStatus} · Changed at ${fact.observedAt}`,
            href: fact.sourceRef,
          }
        : undefined,
    );
  }
  return reviews;
}
