import type { NotionConfig } from '../config/notion.js';
import type { EvidenceClass } from './domain.js';

export type AuthorityDisposition = 'automatic' | 'recommendation' | 'approval';

export type RoadmapView =
  'context' | 'outcome' | 'delivery' | 'release' | 'dependency' | 'evidence' | 'decisions';

export interface NotionSourceBinding {
  dataSourceId: string;
  titlePropertyId: string;
  statusPropertyId: string;
  statusMap: Record<string, 'active' | 'blocked' | 'completed' | 'proposed'>;
  links: Record<string, string>;
}

export interface RmpConfig {
  schemaVersion: '1.0.0';
  authority: Record<EvidenceClass, AuthorityDisposition>;
  views: {
    default: RoadmapView;
    order?: RoadmapView[];
    labels?: Partial<Record<RoadmapView, string>>;
  };
  adapters: {
    enabled: string[];
    notion?: NotionConfig;
    notionSource?: NotionSourceBinding;
  };
  extensions: Record<string, Record<string, unknown>>;
}
