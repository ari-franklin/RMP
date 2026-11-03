import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

import { expect, test } from '@playwright/test';

import { createPackedFixture, runCli } from './package-fixture.js';

test('packed CLI installs valid assets and is idempotent', async () => {
  const fixture = await createPackedFixture();

  const first = await runCli(fixture, [
    'init',
    '--non-interactive',
    '--accept-agents-update',
    '--json',
  ]);
  const second = await runCli(fixture, [
    'init',
    '--non-interactive',
    '--accept-agents-update',
    '--json',
  ]);

  expect(JSON.parse(first.stdout)).toMatchObject({
    command: 'init',
    result: { agentAwareness: 'enabled', agentsAction: 'created' },
  });
  expect(JSON.parse(second.stdout)).toMatchObject({
    command: 'init',
    result: { agentAwareness: 'enabled', agentsAction: 'unchanged', installed: [] },
  });
  const agents = await readFile(join(fixture.root, 'AGENTS.md'), 'utf8');
  expect(agents).toContain('Follow [RMP.md](./RMP.md)');
  expect(agents).toContain('At the start of every task');
  expect(agents).toContain('Before the final response');
  expect(agents).toContain('open `.roadmap/roadmap.html` in Codex');
  expect((await runCli(fixture, ['validate', '--json'])).stdout).toContain('"valid":true');
  expect(
    await readFile(
      join(fixture.packageRoot, 'node_modules', 'roadmap-maintenance-protocol', 'README.md'),
      'utf8',
    ),
  ).toContain('Roadmap Maintenance Protocol');
  expect(
    await readFile(
      join(fixture.packageRoot, 'node_modules', 'roadmap-maintenance-protocol', 'LICENSE'),
      'utf8',
    ),
  ).toContain('MIT License');
});

test('packed upgrade preserves local guidance and sync regenerates quality feedback', async () => {
  const fixture = await createPackedFixture();
  await runCli(fixture, ['init', '--non-interactive', '--accept-agents-update']);
  await writeFile(
    join(fixture.root, 'RMP.md'),
    '# Local protocol\n\nAlways preserve editorial choices.\n',
  );
  const before = await readFile(join(fixture.root, '.roadmap/roadmap.json'), 'utf8');
  const preview = JSON.parse(
    (await runCli(fixture, ['upgrade', '--dry-run', '--json'])).stdout,
  ) as { result: { changed: boolean } };
  expect(preview.result.changed).toBe(true);
  expect(await readFile(join(fixture.root, 'RMP.md'), 'utf8')).not.toContain('RMP:MANAGED:BEGIN');
  await runCli(fixture, ['upgrade']);
  const protocol = await readFile(join(fixture.root, 'RMP.md'), 'utf8');
  expect(protocol).toContain('Decision framing and quality (all roadmaps)');
  expect(protocol).toContain('Always preserve editorial choices.');
  const repeated = JSON.parse((await runCli(fixture, ['upgrade', '--json'])).stdout) as {
    result: { changed: boolean };
  };
  expect(repeated.result.changed).toBe(false);
  await runCli(fixture, ['sync']);
  expect(JSON.parse(await readFile(join(fixture.root, '.roadmap/roadmap.json'), 'utf8'))).toEqual(
    JSON.parse(before),
  );
  expect(await readFile(join(fixture.root, '.roadmap/roadmap.html'), 'utf8')).toContain(
    'Provisional quality findings',
  );
  const assessment = JSON.parse(
    await readFile(join(fixture.root, '.roadmap/assessment.json'), 'utf8'),
  ) as { findings: Array<{ code: string }> };
  expect(
    assessment.findings.some(
      (finding: { code: string }) => finding.code === 'decision-question-missing',
    ),
  ).toBe(true);
});
