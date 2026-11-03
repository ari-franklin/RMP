import { createHash } from 'node:crypto';
import { readFile, realpath } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

import { validateConsistency } from '../core/validate-consistency.js';
import { itemEvidenceIds, type QualityFinding } from '../quality/assess.js';
import { validateRoadmap } from '../schemas/index.js';
import type { Horizon, Roadmap, RoadmapStatus, RmpConfig } from '../types/index.js';
import { resolveRepositoryPath } from '../utils/paths.js';

interface ChildMapping {
  childItemId: string;
  parentItemId: string;
  rationale?: string;
}

interface ChildDefinition {
  id: string;
  path: string;
  mappings: ChildMapping[];
}

export interface PortfolioMappedItem {
  childItemId: string;
  parentItemId: string;
  title: string;
  status: RoadmapStatus;
  horizon: Horizon;
  parentStatus: RoadmapStatus;
  parentHorizon: Horizon;
  evidenceIds: string[];
  rationale?: string;
}

export interface PortfolioChild {
  id: string;
  path: string;
  title?: string;
  revision?: number;
  sourceHash?: string;
  state: 'available' | 'missing' | 'invalid';
  items: PortfolioMappedItem[];
}

export interface PortfolioReport {
  children: PortfolioChild[];
  findings: QualityFinding[];
}

function object(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function text(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function mapping(value: unknown): value is ChildMapping {
  return (
    object(value) &&
    text(value.childItemId) &&
    text(value.parentItemId) &&
    (value.rationale === undefined || text(value.rationale))
  );
}

function definition(value: unknown): value is ChildDefinition {
  return (
    object(value) &&
    text(value.id) &&
    text(value.path) &&
    Array.isArray(value.mappings) &&
    value.mappings.length <= 500 &&
    value.mappings.every(mapping)
  );
}

function mapItems(
  definition: ChildDefinition,
  child: Roadmap,
  parent: Roadmap,
  report: PortfolioReport,
): PortfolioMappedItem[] {
  const items: PortfolioMappedItem[] = [];
  if (!definition.mappings.length)
    report.findings.push({
      code: 'child-mappings-missing',
      message: `${definition.id}: define child-to-parent item mappings before interpreting portfolio progress.`,
    });
  for (const mapping of definition.mappings) {
    const source = child.items.find((item) => item.id === mapping.childItemId);
    const target = parent.items.find((item) => item.id === mapping.parentItemId);
    if (!source || !target) {
      report.findings.push({
        code: 'child-mapping-broken',
        message: `${definition.id}: mapping ${mapping.childItemId} → ${mapping.parentItemId} references an unknown item. Repair the mapping; no progress was inferred.`,
      });
      continue;
    }
    items.push({
      childItemId: source.id,
      parentItemId: target.id,
      title: source.title,
      status: source.status,
      horizon: source.horizon,
      parentStatus: target.status,
      parentHorizon: target.horizon,
      evidenceIds: itemEvidenceIds(source, child),
      ...(mapping.rationale ? { rationale: mapping.rationale } : {}),
    });
    if (source.status !== target.status || source.horizon !== target.horizon) {
      report.findings.push({
        code: mapping.rationale ? 'child-scope-difference' : 'child-parent-disagreement',
        itemId: target.id,
        message: `${definition.id}/${source.id} is ${source.status} / ${source.horizon}; parent ${target.id} is ${target.status} / ${target.horizon}. ${mapping.rationale ? `Recorded scope difference: ${mapping.rationale}` : 'Review the scope and priority difference before changing the parent. Child execution does not set parent priorities or prove its outcome.'}`,
      });
    }
  }
  return items;
}

/** Read only declared children. Reports never authorize transitions or recursively sync. */
export async function inspectPortfolio(
  root: string,
  parent: Roadmap,
  config: RmpConfig,
): Promise<PortfolioReport | undefined> {
  const policy = config.extensions['rmp/portfolio'];
  if (!policy) return undefined;
  const realRoot = await realpath(root);
  const report: PortfolioReport = { children: [], findings: [] };
  if (!Array.isArray(policy.children) || policy.children.length > 50) {
    report.findings.push({
      code: 'portfolio-config-invalid',
      message:
        'Configure rmp/portfolio.children as an array of at most 50 explicitly named local children.',
    });
    return report;
  }
  const seen = new Set<string>();
  for (const entry of policy.children) {
    if (!definition(entry) || seen.has(entry.id)) {
      report.findings.push({
        code: 'portfolio-config-invalid',
        message:
          'Each child needs a unique id, repository-relative path and mappings with childItemId and parentItemId (at most 500).',
      });
      continue;
    }
    seen.add(entry.id);
    const snapshot: PortfolioChild = {
      id: entry.id,
      path: entry.path.replaceAll('\\', '/'),
      state: 'invalid',
      items: [],
    };
    report.children.push(snapshot);
    let sourcePath: string;
    try {
      const childRoot = await resolveRepositoryPath(realRoot, entry.path);
      if (resolve(childRoot) === realRoot) throw new Error('Child references parent');
      // Resolve again at the file boundary so an escaping .roadmap symlink is rejected.
      sourcePath = await resolveRepositoryPath(
        realRoot,
        join(relative(realRoot, childRoot), '.roadmap/roadmap.json'),
      );
      snapshot.path = relative(realRoot, childRoot).replaceAll('\\', '/');
    } catch {
      report.findings.push({
        code: 'child-path-invalid',
        message: `${entry.id}: child path must refer to a separate directory inside this repository without escaping symlinks.`,
      });
      continue;
    }
    try {
      const source = await readFile(sourcePath, 'utf8');
      const validated = validateRoadmap(JSON.parse(source) as unknown);
      if (!validated.valid || validateConsistency(validated.value).length)
        throw new Error('Invalid child state');
      const child = validated.value;
      snapshot.state = 'available';
      snapshot.title = child.title;
      snapshot.revision = child.revision;
      snapshot.sourceHash = `sha256:${createHash('sha256').update(source).digest('hex')}`;
      snapshot.items = mapItems(entry, child, parent, report);
    } catch (error) {
      snapshot.state = (error as NodeJS.ErrnoException).code === 'ENOENT' ? 'missing' : 'invalid';
      report.findings.push({
        code: `child-source-${snapshot.state}`,
        message: `${entry.id}: child roadmap is ${snapshot.state}. Its current progress is unknown; parent state was preserved.`,
      });
    }
  }
  report.children.sort((a, b) => a.id.localeCompare(b.id));
  return report;
}
