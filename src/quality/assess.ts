import type { Roadmap, RoadmapItem } from '../types/index.js';

export interface QualityFinding {
  code: string;
  message: string;
  itemId?: string;
}

function hasText(value: unknown): boolean {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Return only canonical evidence linked to this item, with stable unique ordering. */
export function itemEvidenceIds(item: RoadmapItem, roadmap: Roadmap): string[] {
  const quality = item.extensions['rmp/quality'] ?? {};
  const explicit: unknown[] = Array.isArray(quality.evidenceIds)
    ? (quality.evidenceIds as unknown[])
    : [];
  const known = new Set(roadmap.evidence.map((entry) => entry.id));
  const references: unknown[] = [
    ...explicit,
    ...(item.measurements ?? []).flatMap((measurement) => measurement.evidenceIds),
    ...(item.schedule?.evidenceIds ?? []),
    ...roadmap.evidence
      .filter((entry) => entry.extensions['rmp.dev/transition']?.itemId === item.id)
      .map((entry) => entry.id),
  ];
  return [
    ...new Set(references.filter((id): id is string => typeof id === 'string' && known.has(id))),
  ].sort();
}

/** Advisory only: findings never authorize transitions or rewrite strategic choices. */
export function assessRoadmap(roadmap: Roadmap): QualityFinding[] {
  const findings: QualityFinding[] = [];
  const framing = roadmap.extensions['rmp/decision'] ?? {};
  for (const [field, code, instruction] of [
    ['audience', 'decision-audience-missing', 'Name who uses this roadmap to make decisions.'],
    ['horizon', 'decision-horizon-missing', 'State the planning horizon without inventing dates.'],
    [
      'decision',
      'decision-question-missing',
      'State the decision this roadmap should help its audience make.',
    ],
  ] as const) {
    if (!hasText(framing[field])) findings.push({ code, message: instruction });
  }
  for (const item of roadmap.items) {
    const quality = item.extensions['rmp/quality'] ?? {};
    const add = (code: string, message: string) =>
      findings.push({ code, message, itemId: item.id });
    const post = item.extensions['content/workflow']?.source === 'notion:writing-ideas';
    if (item.kind === 'outcome') {
      if (!item.signal)
        add(
          'outcome-signal-missing',
          'Define a measurable success signal for the intended change; leave unknown targets explicit.',
        );
      if (!item.measurements?.length)
        add(
          'outcome-measurements-missing',
          'Record an observed measurement with supporting evidence, or identify how it will be collected.',
        );
      if (typeof quality.baseline !== 'number' || !Number.isFinite(quality.baseline))
        add(
          'outcome-baseline-missing',
          'Record the numeric baseline in rmp/quality.baseline, or identify the baseline measurement needed.',
        );
      if (quality.metricKind === 'activity')
        add(
          'outcome-activity-metric',
          'This metric is declared as activity. Add a signal showing the benefit of that activity or explain its role as a supporting measure.',
        );
      else if (
        quality.metricKind !== 'outcome' &&
        item.signal &&
        /\b(posts? published|workstreams?|features? shipped|tasks? completed|deliverables?|roadmaps?|onboarding|documents? (?:created|updated))\b/i.test(
          item.signal.metric,
        )
      )
        add(
          'outcome-possible-activity-metric',
          'This metric may count activity rather than a changed result. Review it and declare metricKind as outcome or activity in rmp/quality; this heuristic cannot establish its meaning.',
        );
    }
    const linked = itemEvidenceIds(item, roadmap).length > 0;
    if (!linked)
      add(
        'item-evidence-missing',
        'Link supporting evidence to this item through rmp/quality.evidenceIds, a measurement, a schedule, or an evidence transition itemId.',
      );
    if (item.confidence === 'high' && !hasText(quality.confidenceBasis))
      add(
        'confidence-basis-missing',
        'Explain what supports high confidence in rmp/quality.confidenceBasis, including whether it concerns scope, delivery, or impact.',
      );
    if (
      !post &&
      item.status === 'active' &&
      item.horizon === 'now' &&
      !hasText(quality.priorityRationale)
    )
      add(
        'priority-rationale-missing',
        'Explain why this active Now item deserves attention ahead of other work in rmp/quality.priorityRationale.',
      );
    if (
      !post &&
      item.horizon === 'next' &&
      item.commitment === 'exploratory' &&
      !hasText(quality.validationQuestion)
    )
      add(
        'validation-question-missing',
        'Name the uncertainty to resolve before committing to this exploratory Next item in rmp/quality.validationQuestion.',
      );
  }
  return findings;
}
