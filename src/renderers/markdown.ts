import { assessRoadmap } from '../quality/assess.js';
import type { PortfolioReport } from '../portfolio/inspect.js';
import { formatLabel } from '../formats/index.js';
import type { Roadmap, TransitionReceipt } from '../types/index.js';
import {
  buildRoadmapViewModel,
  workSummary,
  notionReviews,
  releasePlan,
  releaseStatus,
  horizonLabels,
  directionalDecisions,
  outcomeDetails,
  childRoadmapLink,
  type ProjectedItem,
} from './view-model.js';

function itemLine(item: ProjectedItem): string {
  const schedule = item.scheduleLabel === undefined ? '' : `; ${item.scheduleLabel}`;
  return `- **${item.title}** (${item.status}; ${item.confidence} confidence${schedule})`;
}

function releaseLine(item: ProjectedItem): string {
  const details = [releaseStatus(item), `${item.confidence} confidence`, item.scheduleLabel];
  return `- **${item.title}** (${details.filter(Boolean).join('; ')})`;
}

function section(title: string, items: ProjectedItem[], empty: string): string[] {
  return [`## ${title}`, '', ...(items.length === 0 ? [empty] : items.map(itemLine)), ''];
}

export function renderMarkdown(
  roadmap: Roadmap,
  portfolio?: PortfolioReport,
  history?: readonly TransitionReceipt[],
  showNotionReviews = false,
): string {
  const model = buildRoadmapViewModel(roadmap);
  const decision = roadmap.extensions['rmp/decision'] ?? {};
  const decisionFields = ['audience', 'horizon', 'decision'].flatMap((key) =>
    typeof decision[key] === 'string' ? [`- ${key}: ${decision[key]}`] : [],
  );
  const findings = [...assessRoadmap(roadmap), ...(portfolio?.findings ?? [])];
  const summary = workSummary(model, roadmap, history);
  const { groups, changes } = summary;
  const plan = releasePlan(model, roadmap, summary);
  const decisions = directionalDecisions(roadmap);
  const strategy = roadmap.extensions.strategy ?? roadmap.extensions['rmp/strategy'];
  const assumptions = Array.isArray(strategy?.assumptions)
    ? strategy.assumptions.filter((a): a is string => typeof a === 'string')
    : [];
  const reviews = notionReviews(roadmap, showNotionReviews);
  const recommendations = roadmap.recommendations
    .filter((r) => r.status === 'open')
    .sort((a, b) => a.id.localeCompare(b.id))
    .flatMap((entry) => {
      const suggestion = reviews.get(entry.id);
      if (suggestion) {
        const text = suggestion.text.replace(/[\r\n]+/g, ' ').replace(/[\\[\]<>*_\x60]/g, '\\$&');
        return ['- ' + text + ' [Source](' + suggestion.href + ')'];
      }
      return reviews.has(entry.id) ? [] : [`- ${entry.rationale} (${entry.confidence} confidence)`];
    });
  const lines = [
    `# ${model.title}`,
    '',
    `Revision: ${String(model.revision)} | Schema: ${model.schemaVersion}`,
    `Selected format: ${formatLabel(model.format.selected)}`,
    `Rationale: ${model.format.rationale}`,
    '',
    ...section('Strategic anchor', model.views.outcome.items, 'No measurable outcome is defined.'),
    '## Current focus',
    '',
    ...groups.flatMap(({ label, items }) => [
      `### ${label}`,
      '',
      ...(items.length ? items.map(itemLine) : ['None']),
      '',
    ]),
    ...(decisions.length
      ? [
          '## Decisions',
          '',
          ...decisions.map(
            ({ label, choice, why }) => `- **${choice}** (${label})${why ? ' — ' + why : ''}`,
          ),
          '',
        ]
      : []),
    ...(assumptions.length ? ['## Assumptions', '', ...assumptions.map((a) => '- ' + a), ''] : []),
    '## Outcomes',
    '',
    ...(model.views.outcome.items.length === 0
      ? ['No outcomes are defined. Define the change this work should produce.']
      : model.views.outcome.items.flatMap((item) => [
          itemLine(item) + ` · ${horizonLabels[item.horizon]}`,
          ...outcomeDetails(item, roadmap).map((detail) => `  - ${detail}`),
        ])),
    '',
    ...(decisionFields.length ? ['## Decision frame', '', ...decisionFields] : []),
    '',
    '## Provisional quality findings',
    '',
    'Advisory only; recorded state and strategic authority are preserved.',
    ...(findings.length === 0
      ? ['No quality gaps detected.']
      : findings.map(
          (finding) =>
            `- ${finding.itemId === undefined ? '' : finding.itemId + ': '}${finding.message}`,
        )),
    '',
    ...(portfolio === undefined
      ? []
      : [
          '## Child roadmaps',
          '',
          'Independent snapshots; parent priorities remain authoritative.',
          ...portfolio.children.flatMap((child) => {
            const href = child.state === 'available' ? childRoadmapLink(child.path) : undefined;
            return [
              `- ${href === undefined ? (child.title ?? child.id) : `[${child.title ?? child.id}](${href.slice(3)})`} (${child.state}; revision ${child.revision === undefined ? 'unknown' : String(child.revision)}; source ${child.path}${child.sourceHash === undefined ? '' : `; snapshot ${child.sourceHash}`})`,
              ...child.items.map(
                (item) =>
                  `  - ${item.title}: child ${item.status} / ${item.horizon}; parent ${item.parentStatus} / ${item.parentHorizon}; evidence ${item.evidenceIds.length === 0 ? 'unknown' : item.evidenceIds.join(', ')}`,
              ),
            ];
          }),
          '',
        ]),
    '## Bets and releases',
    '',
    ...(plan.upcoming.length
      ? [
          '### Upcoming bets',
          '',
          ...plan.upcoming.flatMap(({ bet, rank, outcomes }) => [
            `- **${rank === null ? 'Unranked' : String(rank)} · ${bet.title}**${bet.status === 'blocked' ? ' (blocked)' : ''}${bet.scheduleLabel ? ' · ' + bet.scheduleLabel : ''}`,
            ...(outcomes.length
              ? outcomes.map((o) => '  - Outcome: ' + o.title)
              : ['  - No linked outcome']),
          ]),
          '',
        ]
      : []),
    ...(plan.active.length ? ['### In progress', ''] : []),
    ...plan.active.flatMap(({ bet, outcomes, checkpoints }) => [
      releaseLine(bet),
      ...outcomes.map((o) => '  - Outcome: ' + o.title),
      ...checkpoints.map((m) => '  ' + releaseLine(m)),
    ]),
    ...(plan.releases.length ? ['', '### Release history', ''] : []),
    ...plan.releases.flatMap(({ release, published, outcomes, bets, checkpoints }) => [
      `- **${release.title}** · ${published ?? 'Date unknown'}`,
      ...(release.description ? ['  - ' + release.description] : []),
      ...outcomes.map((o) => '  - Outcome: ' + o.title),
      ...[...bets, ...checkpoints].map((m) => '  ' + releaseLine(m)),
    ]),
    ...(plan.upcoming.length || plan.active.length || plan.releases.length
      ? []
      : ['No open bets or past releases.']),
    '',
    ...(changes.length ? ['## Work history', '', ...changes.map((c) => '- ' + c), ''] : []),
    '## Recommendations',
    '',
    ...(recommendations.length ? recommendations : ['No open recommendations.']),
    '',
    '## Evidence',
    '',
    ...(roadmap.evidence.length === 0
      ? ['No evidence is recorded.']
      : [...roadmap.evidence]
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((entry) => `- ${entry.summary} (${entry.class}; ${entry.source})`)),
    '',
    '## Validation needs',
    '',
    ...(model.validationNeeds.length === 0
      ? ['No format-specific validation gaps.']
      : model.validationNeeds.map((need) => `- ${need}`)),
    '',
  ];
  return `${lines.join('\n')}\n`;
}
