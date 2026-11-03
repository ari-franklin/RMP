import { selectFormat, type FormatSelection, type FormatSelectionInput } from '../formats/index.js';
import { itemEvidenceIds } from '../quality/assess.js';
import type {
  Evidence,
  Recommendation,
  Relationship,
  Roadmap,
  RoadmapItem,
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
  return [
    item.signal === undefined
      ? 'Signal: unknown'
      : `${item.signal.metric}: target ${String(item.signal.target)} ${item.signal.unit}`,
    `Baseline: ${typeof baseline === 'number' ? String(baseline) : 'unknown'}`,
    latest === undefined
      ? 'Latest measurement: unknown'
      : `Latest measurement: ${String(latest.value)} (${latest.observedAt})`,
    ...(item.status === 'completed'
      ? [
          achieved
            ? 'Achieved: supported by measured outcome evidence'
            : 'Completed status recorded; achievement not demonstrated by measured evidence',
        ]
      : []),
    ...evidence.map((entry) => `Evidence: ${entry}`),
    ...roadmap.relationships
      .filter((entry) => entry.type === 'supports' && entry.to === item.id)
      .map((entry) => {
        const source = roadmap.items.find((candidate) => candidate.id === entry.from);
        const ids = source ? itemEvidenceIds(source, roadmap) : [];
        return `Supporting work: ${source?.title ?? entry.from} (${source?.status ?? 'unknown'}). Expected impact: ${entry.expectedImpact ?? 'unknown'}. Evidence: ${ids.length === 0 ? 'unknown' : ids.join(', ')}`;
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
