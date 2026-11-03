import { assessRoadmap } from '../quality/assess.js';
import type { PortfolioReport } from '../portfolio/inspect.js';
import { formatLabel } from '../formats/index.js';
import type { Roadmap } from '../types/index.js';
import {
  buildRoadmapViewModel,
  outcomeDetails,
  childRoadmapLink,
  type ProjectedItem,
} from './view-model.js';

function itemLine(item: ProjectedItem): string {
  const schedule = item.scheduleLabel === undefined ? '' : `; ${item.scheduleLabel}`;
  return `- **${item.title}** (${item.status}; ${item.confidence} confidence${schedule})`;
}

function section(title: string, items: ProjectedItem[], empty: string): string[] {
  return [`## ${title}`, '', ...(items.length === 0 ? [empty] : items.map(itemLine)), ''];
}

export function renderMarkdown(roadmap: Roadmap, portfolio?: PortfolioReport): string {
  const model = buildRoadmapViewModel(roadmap);
  const decision = roadmap.extensions['rmp/decision'] ?? {};
  const findings = [...assessRoadmap(roadmap), ...(portfolio?.findings ?? [])];
  const currentDelivery = model.views.delivery.items.filter(
    (item) => item.horizon !== 'later' || item.commitment !== 'exploratory',
  );
  const blockers = currentDelivery.filter((item) => item.status === 'blocked');
  const lines = [
    `# ${model.title}`,
    '',
    `Revision: ${String(model.revision)} | Schema: ${model.schemaVersion}`,
    `Selected format: ${formatLabel(model.format.selected)}`,
    `Rationale: ${model.format.rationale}`,
    '',
    ...section('Strategic anchor', model.views.outcome.items, 'No measurable outcome is defined.'),
    ...section('Current focus', currentDelivery, 'No current delivery work is defined.'),
    '## Outcomes',
    '',
    ...(model.views.outcome.items.length === 0
      ? ['No outcomes are defined. Define the change this work should produce.']
      : model.views.outcome.items.flatMap((item) => [
          itemLine(item),
          ...outcomeDetails(item, roadmap).map((detail) => `  - ${detail}`),
        ])),
    '',
    '## Decision frame',
    '',
    ...['audience', 'horizon', 'decision'].map(
      (key) => `- ${key}: ${typeof decision[key] === 'string' ? decision[key] : 'unknown'}`,
    ),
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
    ...section('Releases', model.views.release.items, 'No releases are defined.'),
    ...section('Blockers', blockers, 'No blockers are recorded.'),
    '## Recommendations',
    '',
    ...(roadmap.recommendations.length === 0
      ? ['No open recommendations.']
      : roadmap.recommendations
          .filter((entry) => entry.status === 'open')
          .sort((a, b) => a.id.localeCompare(b.id))
          .map((entry) => `- ${entry.rationale} (${entry.confidence} confidence)`)),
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
