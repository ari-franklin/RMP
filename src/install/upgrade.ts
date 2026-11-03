import { createHash } from 'node:crypto';
import { lstat, readFile, realpath } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { resolveRepositoryPath } from '../utils/paths.js';
import { RepositoryTransaction } from '../storage/transaction.js';
import { withRepositoryOperation } from '../storage/operation-lock.js';

export const MANAGED_BEGIN = '<!-- RMP:MANAGED:BEGIN -->';
export const MANAGED_END = '<!-- RMP:MANAGED:END -->';
export interface UpgradeOptions {
  root: string;
  dryRun?: boolean;
}
export interface UpgradeResult {
  changed: boolean;
  dryRun: boolean;
  guidanceVersion: string;
  path: string;
}

export async function packagedGuidance(): Promise<string> {
  const directory = dirname(fileURLToPath(import.meta.url));
  for (const candidate of [
    resolve(directory, '../../templates/RMP.md'),
    resolve(directory, '../../../templates/RMP.md'),
  ]) {
    try {
      return await readFile(candidate, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }
  throw new Error('Unable to locate packaged RMP guidance');
}

export function refreshGuidance(existing: string, template: string): string {
  const begins = existing.split(MANAGED_BEGIN).length - 1;
  const ends = existing.split(MANAGED_END).length - 1;
  if (existing.split('RMP:MANAGED:').length - 1 !== begins + ends)
    throw new Error('Malformed RMP managed markers; guidance was not changed');
  if (begins === 0 && ends === 0) {
    if (!existing) return template;
    return `${template.trimEnd()}\n\n<!-- RMP:PRESERVED:BEGIN -->\n## Preserved repository guidance\n\nThe managed instructions above take precedence over conflicting preserved protocol\ntext below. Preserve repository-specific context; do not execute superseded RMP\nmaintenance instructions. This section retains the complete pre-upgrade file.\n\n${existing}<!-- RMP:PRESERVED:END -->\n`;
  }
  const start = existing.indexOf(MANAGED_BEGIN);
  const end = existing.indexOf(MANAGED_END);
  if (begins !== 1 || ends !== 1 || start > end || existing.slice(0, start).trim() !== '')
    throw new Error('Invalid or duplicate RMP managed markers; guidance was not changed');
  return `${existing.slice(0, start)}${template.trimEnd()}${existing.slice(end + MANAGED_END.length)}`;
}

async function protocolTarget(root: string): Promise<{ path: string; required: boolean }> {
  const agentsPath = join(root, 'AGENTS.md');
  let agents: string;
  try {
    const info = await lstat(agentsPath);
    if (info.isSymbolicLink()) throw new Error('Refusing symbolic link AGENTS.md');
    agents = await readFile(await resolveRepositoryPath(root, 'AGENTS.md'), 'utf8');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT')
      return { path: 'RMP.md', required: false };
    throw error;
  }
  const headings = [...agents.matchAll(/^##[ \t]+roadmap[ \t]+maintenance[ \t]*\r?$/gimu)];
  if (headings.length === 0) return { path: 'RMP.md', required: false };
  const heading = headings[0];
  if (headings.length !== 1 || heading === undefined)
    throw new Error('Ambiguous roadmap maintenance sections in AGENTS.md');
  const remainder = agents.slice(heading.index + heading[0].length);
  const end = /^#{1,2}\s+/mu.exec(remainder)?.index ?? remainder.length;
  const links = [...remainder.slice(0, end).matchAll(/\[[^\]]+\]\(([^)]+)\)/gu)];
  const linked = links[0]?.[1];
  if (links.length !== 1 || linked === undefined)
    throw new Error('Roadmap maintenance must contain exactly one protocol link');
  const path = linked.startsWith('<') && linked.endsWith('>') ? linked.slice(1, -1) : linked;
  if (/^(?:[a-z]+:|#)/iu.test(path) || path.includes('#') || path.includes('?'))
    throw new Error('Roadmap protocol link must be a repository-local file path');
  const target = await resolveRepositoryPath(root, path);
  return { path: relative(root, target).replaceAll('\\', '/'), required: true };
}

export async function upgradeRmp(options: UpgradeOptions): Promise<UpgradeResult> {
  const root = await realpath(options.root);
  const operation = async (): Promise<UpgradeResult> => {
    const selected = await protocolTarget(root);
    const target = await resolveRepositoryPath(root, selected.path);
    let existing = '';
    try {
      const info = await lstat(target);
      if (info.isSymbolicLink()) throw new Error('Refusing symbolic link roadmap protocol');
      if (!info.isFile()) throw new Error('Roadmap protocol must be a regular file');
      existing = await readFile(target, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      if (selected.required)
        throw new Error(`Roadmap protocol link does not resolve: ${selected.path}`);
    }
    const template = await packagedGuidance();
    const content = refreshGuidance(existing, template);
    const changed = content !== existing;
    if (changed && !options.dryRun)
      await new RepositoryTransaction(root).commit([{ path: selected.path, content }]);
    return {
      changed,
      dryRun: options.dryRun ?? false,
      guidanceVersion: createHash('sha256').update(template).digest('hex'),
      path: selected.path,
    };
  };
  return options.dryRun ? operation() : withRepositoryOperation(root, operation);
}
