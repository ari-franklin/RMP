import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { inspectGuidance } from '../../src/quality/guidance.js';
import { upgradeRmp } from '../../src/install/upgrade.js';

describe('installed guidance inspection', () => {
  it('detects outdated instructions without writing and recognizes an upgraded protocol', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-guidance-'));
    await writeFile(join(root, 'RMP.md'), '# Old local guidance\n');
    expect(await inspectGuidance(root)).toMatchObject({ state: 'outdated', path: 'RMP.md' });
    expect(await readFile(join(root, 'RMP.md'), 'utf8')).toBe('# Old local guidance\n');
    await upgradeRmp({ root });
    expect(await inspectGuidance(root)).toMatchObject({ state: 'current', path: 'RMP.md' });
  });
  it('surfaces invalid protocol boundaries without stopping factual synchronization', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-guidance-'));
    await writeFile(join(root, 'RMP.md'), '<!-- RMP:MANAGED:BEGIN -->');
    expect(await inspectGuidance(root)).toMatchObject({ state: 'invalid' });
  });
});
