import { copyFile, mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it, vi } from 'vitest';

import { runSync } from '../../src/core/run-sync.js';

it.each([true, false])(
  'checks unknown targets only for enabled connections (enabled %s)',
  async (connected) => {
    const root = await mkdtemp(join(tmpdir(), 'rmp-binding-'));
    const dir = join(root, '.roadmap');
    await mkdir(dir);
    await copyFile('templates/roadmap.json', join(dir, 'roadmap.json'));
    const adapters = {
      enabled: connected ? ['notion-source'] : [],
      notionSource: {
        dataSourceId: '11111111-1111-4111-8111-111111111111',
        titlePropertyId: 'title',
        statusPropertyId: 'status',
        statusMap: { review: 'active' },
        links: {
          '11111111111141118111111111111111': 'del-cli',
          '22222222222242228222222222222222': 'del-missing',
        },
      },
    };
    await writeFile(join(dir, 'config.json'), JSON.stringify({ adapters }));
    const environment = vi.fn(() => undefined);
    const fetch = vi.fn<typeof globalThis.fetch>();
    const result = runSync({ root, mode: 'sync', notion: { environment, transport: { fetch } } });
    if (connected) await expect(result).rejects.toThrow('unknown roadmap item');
    else expect((await result).degraded).toBe(false);
    expect(environment).not.toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
  },
);
