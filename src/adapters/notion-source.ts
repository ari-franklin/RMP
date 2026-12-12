import type { NotionSourceBinding } from '../types/config.js';
import type { SourceHealth } from './notion-types.js';
import type { NotionRuntimeOptions } from './factory.js';
import { collectNotionSource } from './notion.js';
import { withNotionDefaults } from '../config/notion.js';

export type Row = { page: string; option: string; at: string };
export type Read = { health: SourceHealth; rows?: Row[]; unlinked: number };

export async function readLinked(
  binding: NotionSourceBinding,
  runtime: NotionRuntimeOptions & { offline?: boolean },
): Promise<Read> {
  const { dataSourceId, titlePropertyId, statusPropertyId } = binding;
  const environment = runtime.environment ?? ((key: string) => process.env[key]);
  const result = await collectNotionSource({
    ...runtime,
    enabled: true,
    environment: (key) => (key === 'RMP_NOTION_TOKEN' ? environment(key) : undefined),
    statusOptionIds: Object.keys(binding.statusMap),
    config: withNotionDefaults({ dataSourceId, titlePropertyId, statusPropertyId }),
  });
  if (!result.ok) return { health: result.health, unlinked: 0 };
  const rows: Row[] = [];
  let unlinked = 0;
  for (const post of result.collection.snapshot.posts) {
    if (!Object.hasOwn(binding.links, post.pageId)) unlinked++;
    else if (!post.archived && !post.inTrash)
      rows.push({ page: post.pageId, option: post.statusOptionId, at: post.lastEditedAt });
  }
  return { health: result.health, rows, unlinked };
}
