import type { Evidence, NotionSourceBinding, Roadmap, RoadmapStatus } from '../types/index.js';
import { contentId } from '../utils/ids.js';
import { createRecommendation } from './create-recommendation.js';

export function notionSuggestion(itemId: string, proposedStatus: RoadmapStatus, fact: Evidence) {
  return createRecommendation({
    itemId,
    proposedStatus,
    supportingEvidence: [fact],
    requiredApprover: 'roadmap-owner',
    rationale: itemId + ' — Notion suggests ' + proposedStatus + '. Review the linked source.',
  });
}

/** Review a complete read only. An empty read retires open suggestions. */
export function review(
  base: Roadmap,
  binding: NotionSourceBinding,
  rows: readonly { page: string; option: string; at: string }[],
): Roadmap {
  const next = structuredClone(base);
  const items = new Map(next.items.map((item) => [item.id, item]));
  const known = new Set(next.recommendations.map((rec) => rec.id));
  const wanted = new Set<string>();
  const latest = new Map<string, Evidence>();
  const owned = new Map<string, Evidence>();
  // Evidence is appended in observation order. Source edit times can tie on remapping.
  for (const fact of next.evidence) {
    if (fact.source !== 'notion-source') continue;
    latest.set(fact.sourceRef, fact);
    owned.set(fact.id, fact);
  }

  let changed = false;
  for (const row of rows) {
    const target = binding.links[row.page];
    const item = target && items.get(target);
    if (!item) continue;

    const sourceRef = 'https://www.notion.so/' + row.page;
    const proposed = Object.hasOwn(binding.statusMap, row.option)
      ? binding.statusMap[row.option]
      : undefined;
    const key = contentId('obs', [
      binding.dataSourceId,
      row.page,
      item.id,
      row.option,
      proposed ?? null,
    ]);
    let fact = latest.get(sourceRef);
    if (fact?.extensions['rmp/notion']?.key !== key) {
      fact = {
        id: contentId('ev', [key, fact?.id ?? null]),
        class: 'deterministic',
        source: 'notion-source',
        sourceRef,
        observedAt: row.at,
        summary: 'Linked Notion status observed for ' + item.id,
        extensions: { 'rmp/notion': { key, itemId: item.id, option: row.option } },
      };
      next.evidence.push(fact);
      latest.set(sourceRef, fact);
      changed = true;
    }
    if (
      !proposed ||
      proposed === item.status ||
      !['milestone', 'deliverable'].includes(item.kind) ||
      ['completed', 'cancelled'].includes(item.status)
    )
      continue;
    const rec = notionSuggestion(item.id, proposed, fact);
    wanted.add(rec.id);
    if (!known.has(rec.id)) {
      next.recommendations.push(rec);
      known.add(rec.id);
      changed = true;
    }
  }

  for (const rec of next.recommendations) {
    if (rec.status !== 'open' || wanted.has(rec.id) || rec.supportingEvidenceIds.length !== 1)
      continue;
    const fact = owned.get(rec.supportingEvidenceIds[0] ?? '');
    // Independent recommendations can cite the same fact. Only retire ones we created.
    if (fact && notionSuggestion(rec.itemId, rec.proposedStatus, fact).id === rec.id) {
      rec.status = 'superseded';
      changed = true;
    }
  }
  if (changed) next.revision++;
  return next;
}
