import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { npmCliPath } from '../helpers/npm.js';

describe('package bootstrap', () => {
  it('builds an executable CLI that reports its version', () => {
    // Keep the same relative path to schemas as dist, without sharing another suite's build.
    const outDir = mkdtempSync('.smoke-');
    try {
      execFileSync(process.execPath, [npmCliPath(), 'run', 'build', '--', '--outDir', outDir], {
        stdio: 'pipe',
      });
      const output = execFileSync(process.execPath, [join(outDir, 'cli.js'), '--version'], {
        encoding: 'utf8',
      });
      expect(output.trim()).toMatch(/^\d+\.\d+\.\d+$/);
    } finally {
      rmSync(outDir, { recursive: true, force: true });
    }
  });
});
