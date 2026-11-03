import { mkdtemp, readFile, writeFile, readdir, symlink, mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { refreshGuidance, upgradeRmp } from '../../../src/install/upgrade.js';

describe('managed guidance upgrades', () => {
  it('preserves legacy instructions, adds precedence, and is idempotent', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    const legacy = '# My protocol\nCustom local rule.\n';
    await writeFile(join(root, 'RMP.md'), legacy);
    expect((await upgradeRmp({ root })).changed).toBe(true);
    const content = await readFile(join(root, 'RMP.md'), 'utf8');
    expect(content).toContain(legacy);
    expect(content).toContain('take precedence');
    expect(content).toContain('rmp/decision');
    expect((await upgradeRmp({ root })).changed).toBe(false);
    expect(await readFile(join(root, 'RMP.md'), 'utf8')).toBe(content);
  });
  it('dry run does not write even for a missing protocol', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    expect((await upgradeRmp({ root, dryRun: true })).changed).toBe(true);
    expect(await readdir(root)).toEqual([]);
  });
  it.each([
    '<!-- RMP:MANAGED:BEGIN -->',
    '<!-- RMP:MANAGED:END -->',
    '<!-- RMP:MANAGED:BEGIN',
    '<!-- RMP:MANAGED:UNKNOWN -->',
    '<!-- RMP:MANAGED:BEGIN -->\n<!-- RMP:MANAGED:BEGIN -->\n<!-- RMP:MANAGED:END -->',
  ])('refuses malformed markers: %s', async (content) => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    await writeFile(join(root, 'RMP.md'), content);
    await expect(upgradeRmp({ root })).rejects.toThrow('markers');
    expect(await readFile(join(root, 'RMP.md'), 'utf8')).toBe(content);
  });
  it('rejects symlinked protocol without modifying its target', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    const target = join(root, 'custom.md');
    await writeFile(target, 'local');
    await symlink(target, join(root, 'RMP.md'));
    await expect(upgradeRmp({ root })).rejects.toThrow(/symbolic link|symlink/);
    expect(await readFile(target, 'utf8')).toBe('local');
  });
  it('refreshes only managed content while preserving local additions verbatim', () => {
    const old = '<!-- RMP:MANAGED:BEGIN -->\nold\n<!-- RMP:MANAGED:END -->\n\n## Local\nDo this.\n';
    const template = '<!-- RMP:MANAGED:BEGIN -->\nnew\n<!-- RMP:MANAGED:END -->\n';
    expect(refreshGuidance(old, template)).toBe(template + '\n## Local\nDo this.\n');
    expect(() =>
      refreshGuidance('<!-- RMP:MANAGED:END --><!-- RMP:MANAGED:BEGIN -->', template),
    ).toThrow('markers');
    expect(() => refreshGuidance('local\n' + old, template)).toThrow('markers');
  });
  it('upgrades the single custom activation target while retaining local content', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    await mkdir(join(root, 'docs'));
    await writeFile(
      join(root, 'AGENTS.md'),
      '## Roadmap maintenance\r\nFollow [Protocol](<./docs/protocol.md>).\r\n## Other\r\n[Website](https://example.com)',
    );
    await writeFile(join(root, 'docs/protocol.md'), 'Custom local rule.\n');
    expect((await upgradeRmp({ root, dryRun: true })).path).toBe('docs/protocol.md');
    expect(await readFile(join(root, 'docs/protocol.md'), 'utf8')).toBe('Custom local rule.\n');
    const result = await upgradeRmp({ root });
    expect(result.path).toBe('docs/protocol.md');
    expect(await readFile(join(root, 'docs/protocol.md'), 'utf8')).toContain(
      'Custom local rule.\n',
    );
    expect(await readdir(root)).not.toContain('RMP.md');
    expect((await upgradeRmp({ root })).changed).toBe(false);
  });
  it.each([
    '[one](./one.md) [two](./two.md)',
    'No activation link.',
    '[missing](./missing.md)',
    '[escape](../outside.md)',
    '[web](https://example.com/protocol.md)',
  ])('refuses ambiguous, broken, or unsafe activation: %s', async (activation) => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    await writeFile(join(root, 'AGENTS.md'), '## Roadmap maintenance\n' + activation);
    await expect(upgradeRmp({ root })).rejects.toThrow();
    expect(await readdir(root)).toEqual(['AGENTS.md']);
  });
  it('refuses custom targets escaping through a directory symlink', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    const outside = await mkdtemp(join(tmpdir(), 'rmp-outside-'));
    await writeFile(join(outside, 'protocol.md'), 'original');
    await symlink(outside, join(root, 'docs'));
    await writeFile(
      join(root, 'AGENTS.md'),
      '## Roadmap maintenance\n[Protocol](./docs/protocol.md)',
    );
    await expect(upgradeRmp({ root })).rejects.toThrow();
    expect(await readFile(join(outside, 'protocol.md'), 'utf8')).toBe('original');
  });
  it('defaults to root protocol when AGENTS has no activation section', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    await writeFile(join(root, 'AGENTS.md'), '## Other instructions\nRead [docs](./docs.md).');
    expect((await upgradeRmp({ root })).path).toBe('RMP.md');
  });
  it('refuses duplicate activation sections without writes', async () => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-upgrade-'));
    await writeFile(
      join(root, 'AGENTS.md'),
      '## Roadmap maintenance\n[P](./RMP.md)\n## Roadmap maintenance\n[P](./other.md)',
    );
    await expect(upgradeRmp({ root })).rejects.toThrow('Ambiguous');
    expect(await readdir(root)).toEqual(['AGENTS.md']);
  });
});
