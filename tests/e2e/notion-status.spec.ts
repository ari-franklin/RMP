import { expect, test } from '@playwright/test';
import { renderSourceNotice } from '../../src/core/source-health.js';
import { renderHtml } from '../../src/renderers/html.js';
import { roadmap } from '../unit/core/helpers.js';

for (const state of ['fresh', 'stale', 'offline', 'uninitialized'] as const) {
  test(`compact Notion indicator for ${state}`, async ({ page }) => {
    const synced = state === 'fresh';
    await page.setContent(
      renderSourceNotice(renderHtml(roadmap()), {
        provider: 'notion',
        state,
        ...(state === 'uninitialized' ? {} : { lastSuccessfulAt: '2026-12-12T10:00:00.000Z' }),
      }),
    );
    const status = page.locator('[data-source-health]');
    await expect(status).toContainText(synced ? 'Notion data synced' : 'Notion data not synced');
    await expect(status).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
    await expect(status.locator('[aria-hidden="true"]')).toHaveCSS(
      'background-color',
      synced ? 'rgb(22, 163, 74)' : 'rgb(234, 179, 8)',
    );
    await expect(status).toContainText(
      state === 'uninitialized' ? 'No successful refresh yet' : '10:00 UTC',
    );
    if (state === 'offline') await expect(status).toContainText('Offline');
    if (state === 'stale') await expect(status).toContainText('Stale');
    expect((await status.boundingBox())?.height).toBeLessThan(44);
    await page.setViewportSize({ width: 375, height: 800 });
    for (const part of await status.locator(':scope > span').all()) {
      await expect(part).toBeInViewport({ ratio: 1 });
    }
  });
}
