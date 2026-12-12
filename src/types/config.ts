import type { NotionConfig } from '../config/notion.js';
import type { EvidenceClass } from './domain.js';

export type AuthorityDisposition = 'automatic' | 'recommendation' | 'approval';

export type RoadmapView =
  'context' | 'outcome' | 'delivery' | 'release' | 'dependency' | 'evidence' | 'decisions';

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
  };
  extensions: Record<string, Record<string, unknown>>;
}
