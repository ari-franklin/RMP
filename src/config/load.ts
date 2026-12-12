import { withNotionDefaults } from './notion.js';
import { diagnosticsFromAjv, validateConfigSchema } from '../schemas/index.js';
import type { RmpConfig, ValidationDiagnostic } from '../types/index.js';
import { defaultConfig } from './defaults.js';

export type ConfigLoadResult =
  | { valid: true; config: RmpConfig; diagnostics: [] }
  | { valid: false; diagnostics: ValidationDiagnostic[]; config?: undefined };

export function loadConfig(value: unknown): ConfigLoadResult {
  if (!validateConfigSchema(value)) {
    return { valid: false, diagnostics: diagnosticsFromAjv(validateConfigSchema.errors) };
  }

  const input = value as Partial<RmpConfig>;
  const enabled = input.adapters?.enabled ?? [];
  const binding = input.adapters?.notionSource;
  const targets = Object.values(binding?.links ?? {});
  if (
    (enabled.includes('notion-source') && (!binding || enabled.includes('notion'))) ||
    new Set(targets).size !== targets.length ||
    (binding && binding.titlePropertyId === binding.statusPropertyId)
  ) {
    return {
      valid: false,
      diagnostics: [
        {
          pointer: '/adapters/notionSource',
          keyword: 'binding',
          message:
            'Enable only one Notion adapter and provide distinct properties and unique item links.',
        },
      ],
    };
  }

  return {
    valid: true,
    diagnostics: [],
    config: {
      ...defaultConfig,
      ...input,
      authority: { ...defaultConfig.authority, ...input.authority },
      views: { ...defaultConfig.views, ...input.views },
      adapters: {
        ...defaultConfig.adapters,
        ...input.adapters,
        ...(input.adapters?.notion === undefined
          ? {}
          : { notion: withNotionDefaults(input.adapters.notion) }),
      },
      extensions: { ...defaultConfig.extensions, ...input.extensions },
    },
  };
}
