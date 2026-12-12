import { readFile } from 'node:fs/promises';
import { resolveRepositoryPath } from '../utils/paths.js';
import { contentId } from '../utils/ids.js';
import type { RmpConfig } from '../types/index.js';
import type { Row } from '../adapters/notion-source.js';
import type { SourceHealth } from '../adapters/notion-types.js';

export function readSourceHealth(text: string | undefined): SourceHealth | undefined {
  if (!text) return undefined;
  const value = JSON.parse(text) as Record<string, unknown>;
  if (
    value.provider !== 'notion' ||
    typeof value.state !== 'string' ||
    !['fresh', 'stale', 'offline', 'uninitialized'].includes(value.state)
  )
    throw new Error('Invalid source health');
  const result: SourceHealth = { provider: 'notion', state: value.state as SourceHealth['state'] };
  for (const key of ['lastAttemptAt', 'lastSuccessfulAt'] as const) {
    const date = value[key];
    if (date === undefined) continue;
    if (
      typeof date !== 'string' ||
      !/^\d{4}-\d{2}-\d{2}T/.test(date) ||
      !Number.isFinite(Date.parse(date))
    )
      throw new Error('Invalid source health timestamp');
    result[key] = new Date(date).toISOString();
  }
  if (value.errorCode !== undefined) {
    if (
      typeof value.errorCode !== 'string' ||
      !['auth', 'access', 'schema', 'timeout', 'limit', 'transport', 'incomplete'].includes(
        value.errorCode,
      )
    )
      throw new Error('Invalid source health category');
    result.errorCode = value.errorCode as NonNullable<SourceHealth['errorCode']>;
  }
  return result;
}
export function failedSourceHealth(
  attempt: SourceHealth,
  previous: SourceHealth | undefined,
  hasSnapshot: boolean,
): SourceHealth {
  return {
    provider: 'notion',
    state: attempt.state === 'offline' ? 'offline' : hasSnapshot ? 'stale' : 'uninitialized',
    ...(attempt.lastAttemptAt ? { lastAttemptAt: attempt.lastAttemptAt } : {}),
    ...(hasSnapshot && previous?.lastSuccessfulAt
      ? { lastSuccessfulAt: previous.lastSuccessfulAt }
      : {}),
    ...(attempt.errorCode ? { errorCode: attempt.errorCode } : {}),
  };
}
export function sourceHealthMessage(health: SourceHealth): string {
  const status = {
    fresh: 'Notion data is current.',
    stale: 'Notion data is stale; showing the last good roadmap.',
    offline: 'Notion is offline; no refresh was attempted.',
    uninitialized: 'Notion has not completed a successful refresh.',
  }[health.state];
  return `${status} Last successful refresh: ${health.lastSuccessfulAt ?? 'never'}.${health.errorCode ? ` Refresh issue: ${health.errorCode}.` : ''}`;
}
export function renderSourceNotice(html: string, health: SourceHealth | undefined): string {
  if (!health) return html;
  const synced = health.state === 'fresh';
  const label = synced ? 'Notion data synced' : 'Notion data not synced';
  const reason = {
    fresh: '',
    stale: 'Stale data',
    offline: 'Offline, no refresh attempted',
    uninitialized: '',
  }[health.state];
  const date = health.lastSuccessfulAt ? new Date(health.lastSuccessfulAt) : undefined;
  const time =
    date && Number.isFinite(date.getTime())
      ? `<time datetime="${date.toISOString()}">${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' })} · ${date.toISOString().slice(11, 16)} UTC</time>`
      : undefined;
  const details = [
    reason,
    time ? (synced ? time : 'Last synced ' + time) : 'No successful refresh yet',
  ]
    .filter(Boolean)
    .join(' · ');
  const notice = `<aside role="status" data-source-health="${health.state}" style="display:flex;align-items:center;flex-wrap:wrap;gap:2px 10px;max-width:1280px;margin:0 auto;padding:12px 4vw 0;box-sizing:content-box;font-size:13px;line-height:1.5;color:var(--muted,#5a6875)">
    <span style="display:inline-flex;align-items:center;gap:7px;font-weight:500;color:var(--text,#17212b)"><span aria-hidden="true" style="width:8px;height:8px;border-radius:50%;background:${synced ? '#16a34a' : '#eab308'}"></span>${label}</span>
    <span>${details}</span>
  </aside>`;
  return html.replace(/<body\b[^>]*>/i, (body) => body + notice);
}

export function sourceFiles(config: RmpConfig) {
  const binding = config.adapters.enabled.includes('notion-source')
    ? config.adapters.notionSource
    : undefined;
  const name = binding ? 'notion-source' : 'notion';
  return {
    binding,
    fingerprint: binding ? contentId('binding', binding) : undefined,
    cache: binding ? '.roadmap/sources/notion-source.json' : '.roadmap/sources/notion-posts.json',
    health: `.roadmap/sources/${name}-health.json`,
  };
}

export function observationCache(fingerprint: string, rows: Row[]) {
  return { version: 1, fingerprint, rows, hash: contentId('rows', [fingerprint, rows]) };
}

function savedHealth(
  paths: ReturnType<typeof sourceFiles>,
  healthText?: string,
  snapshotText?: string,
) {
  if (!paths.fingerprint) return readSourceHealth(healthText);
  if (!healthText) return undefined;
  try {
    const record = JSON.parse(healthText) as { fingerprint?: unknown };
    if (record.fingerprint !== paths.fingerprint) return undefined;
    const health = readSourceHealth(healthText);
    if (!health?.lastSuccessfulAt)
      return health?.state === 'offline' || health?.state === 'uninitialized' ? health : undefined;
    if (!snapshotText) return undefined;
    const cache = JSON.parse(snapshotText) as ReturnType<typeof observationCache>;
    if (
      cache.version !== 1 ||
      cache.fingerprint !== paths.fingerprint ||
      !Array.isArray(cache.rows) ||
      cache.hash !== contentId('rows', [paths.fingerprint, cache.rows])
    )
      return undefined;
    return health;
  } catch {
    // An unreadable generation must never authorize a current or stale notice.
    return undefined;
  }
}

export async function readSourceState(root: string, config: RmpConfig) {
  const paths = sourceFiles(config);
  if (!paths.binding && !config.adapters.enabled.includes('notion'))
    return { health: undefined, healthText: undefined, snapshotText: undefined };
  async function read(path: string) {
    const resolved = await resolveRepositoryPath(root, path);
    try {
      return await readFile(resolved, 'utf8');
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
      throw error;
    }
  }
  const healthText = await read(paths.health);
  const snapshotText = await read(paths.cache);
  return { healthText, snapshotText, health: savedHealth(paths, healthText, snapshotText) };
}
