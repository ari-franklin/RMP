import { upgradeRmp } from '../install/upgrade.js';

export interface GuidanceCheck {
  state: 'current' | 'outdated' | 'invalid';
  path?: string;
  version?: string;
  message: string;
}

/** Inspection never refreshes instructions as a side effect of factual sync. */
export async function inspectGuidance(root: string): Promise<GuidanceCheck> {
  try {
    const preview = await upgradeRmp({ root, dryRun: true });
    return {
      state: preview.changed ? 'outdated' : 'current',
      path: preview.path,
      version: preview.guidanceVersion,
      message: preview.changed
        ? `Roadmap guidance in ${preview.path} needs updating. Run rmp upgrade, then sync.`
        : 'Installed roadmap guidance is current.',
    };
  } catch (error) {
    return {
      state: 'invalid',
      message: `Roadmap guidance could not be checked: ${error instanceof Error ? error.message : 'unknown error'}. Repair the protocol link or managed boundaries before upgrading.`,
    };
  }
}
