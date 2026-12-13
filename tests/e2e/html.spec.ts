import { expect, test } from '@playwright/test';

import type { Roadmap } from '../../src/types/index.js';
import { renderHtml } from '../../src/renderers/html.js';

const state: Roadmap = {
  schemaVersion: '1.0.0',
  revision: 4,
  title: 'Offline roadmap',
  items: [
    {
      id: 'out-adoption',
      kind: 'outcome',
      title: 'Increase adoption',
      status: 'active',
      horizon: 'now',
      commitment: 'planned',
      confidence: 'medium',
      signal: { metric: 'weekly active repositories', target: 10, unit: 'repositories' },
      measurements: [],
      extensions: {},
    },
    {
      id: 'del-html',
      kind: 'deliverable',
      title: 'Standalone HTML',
      status: 'active',
      horizon: 'now',
      commitment: 'committed',
      confidence: 'high',
      extensions: {},
    },
  ],
  relationships: [{ from: 'del-html', to: 'out-adoption', type: 'supports' }],
  evidence: [],
  recommendations: [],
  extensions: { 'rmp/view': { deliveryWindows: ['30 days', '60 days', '90 days'] } },
};

test('supports offline keyboard navigation and filtering', async ({ page }) => {
  let requests = 0;
  await page.route('**/*', async (route) => {
    requests += 1;
    await route.abort();
  });
  await page.setContent(renderHtml(state));

  const outcomeTab = page.getByRole('tab', { name: 'Outcomes' });
  await outcomeTab.focus();
  await outcomeTab.press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Delivery' })).toHaveAttribute(
    'aria-selected',
    'true',
  );

  await outcomeTab.click();
  await page.getByRole('combobox', { name: 'Filter by status' }).selectOption('completed');
  await expect(page.locator('[role="tabpanel"]:not([hidden]) [data-item]:visible')).toHaveCount(0);
  await page.getByRole('combobox', { name: 'Filter by status' }).selectOption('all');
  await expect(page.locator('[role="tabpanel"]:not([hidden]) [data-item]:visible')).toHaveCount(1);

  expect(requests).toBe(0);
});

test('stacks without horizontal overflow on mobile and exposes print styles', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.setContent(renderHtml(state));

  expect(
    await page.evaluate<boolean>('document.documentElement.scrollWidth <= window.innerWidth'),
  ).toBe(true);
  expect(
    await page.evaluate<boolean>("document.documentElement.innerHTML.includes('@media print')"),
  ).toBe(true);
});

test('keeps view preferences across revisions without replaying stale drafts', async ({ page }) => {
  let revision = 4;
  await page.route('http://rmp.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: renderHtml({ ...state, revision }, { stateScope: 'repo-a' }),
    }),
  );
  await page.goto('http://rmp.test/');
  await page.getByRole('tab', { name: 'Delivery', exact: true }).click();
  await page.getByRole('textbox', { name: 'Edit first delivery window' }).fill('Unsaved draft');
  await page.getByRole('combobox', { name: 'Filter by status' }).selectOption('active');
  await page.getByRole('combobox', { name: 'Filter by horizon' }).selectOption('now');
  revision += 1;
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Delivery', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('combobox', { name: 'Filter by status' })).toHaveValue('active');
  await expect(page.getByRole('combobox', { name: 'Filter by horizon' })).toHaveValue('now');
  await expect(page.getByRole('textbox', { name: 'Edit first delivery window' })).toHaveText(
    '30 days',
  );
  await expect(page.getByRole('button', { name: 'Save roadmap', exact: true })).toBeDisabled();
});

test('isolates preferences between repositories served at the same URL', async ({ page }) => {
  let scope = 'repo-a';
  await page.route('http://rmp.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: renderHtml(state, { stateScope: scope, defaultView: 'outcome' }),
    }),
  );
  await page.goto('http://rmp.test/');
  await page.getByRole('tab', { name: 'Delivery', exact: true }).click();
  scope = 'repo-b';
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Outcomes', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  scope = 'repo-a';
  await page.reload();
  await expect(page.getByRole('tab', { name: 'Delivery', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
});

test('saving a draft keeps tab and filter preferences after reload', async ({ page }) => {
  let revision = 4;
  await page.route('http://rmp.test/**', async (route) => {
    if (route.request().method() === 'POST') {
      revision += 1;
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, revision }),
      });
    } else {
      await route.fulfill({
        contentType: 'text/html',
        body: renderHtml({ ...state, revision }, { stateScope: 'repo-save' }),
      });
    }
  });
  await page.goto('http://rmp.test/');
  await page.getByRole('tab', { name: 'Delivery', exact: true }).click();
  await page.getByRole('combobox', { name: 'Filter by status' }).selectOption('active');
  await page.getByRole('textbox', { name: 'Edit first delivery window' }).fill('This week');
  await page.getByRole('textbox', { name: 'Edit first delivery window' }).press('Enter');
  await page.getByRole('button', { name: 'Save roadmap', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-revision', '5');
  await expect(page.getByRole('tab', { name: 'Delivery', exact: true })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await expect(page.getByRole('combobox', { name: 'Filter by status' })).toHaveValue('active');
  await expect(page.getByRole('button', { name: 'Save roadmap', exact: true })).toBeDisabled();
});

test('undated roadmap edits save without introducing planning windows', async ({ page }) => {
  let current = { ...structuredClone(state), extensions: {} };
  let saved = false;
  await page.route('http://rmp.test/**', async (route) => {
    if (route.request().method() === 'POST') {
      const payload = route.request().postDataJSON() as {
        itemEdits: Record<string, { title: string }>;
      };
      expect(payload).not.toHaveProperty('deliveryWindows');
      current = {
        ...current,
        revision: current.revision + 1,
        items: current.items.map((item) => ({
          ...item,
          title: payload.itemEdits[item.id]?.title ?? item.title,
        })),
      };
      saved = true;
      await route.fulfill({
        contentType: 'application/json',
        body: JSON.stringify({ ok: true, revision: current.revision }),
      });
    } else {
      await route.fulfill({
        contentType: 'text/html',
        body: renderHtml(current, { stateScope: 'undated-save', defaultView: 'outcome' }),
      });
    }
  });
  await page.goto('http://rmp.test/');
  await page.getByRole('tab', { name: 'Delivery', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Edit first delivery window' })).toHaveCount(0);
  await expect(page.locator('[data-delivery-status="active"]')).toContainText('Standalone HTML');
  await page.getByRole('tab', { name: 'Outcomes', exact: true }).click();
  await page
    .locator('#view-outcome [data-edit-field="title"]')
    .fill('Help more repositories stay current');
  await page.getByRole('button', { name: 'Save roadmap', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-revision', '5');
  expect(saved).toBe(true);
  await expect(page.locator('#view-outcome [data-edit-field="title"]')).toHaveText(
    'Help more repositories stay current',
  );
});

test('uses the configured default after a saved tab disappears', async ({ page }) => {
  let custom = false;
  await page.route('http://views.test/**', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: renderHtml(
        state,
        custom
          ? {
              views: {
                order: ['decisions', 'release'],
                default: 'release',
                labels: { decisions: 'Choices' },
              },
            }
          : {},
      ),
    }),
  );
  await page.goto('http://views.test/');
  await page.getByRole('tab', { name: 'Outcomes' }).click();
  custom = true;
  await page.reload();
  await expect(page.getByRole('tab')).toHaveText(['Choices', 'Bets and releases']);
  await expect(page.getByRole('tab', { name: 'Bets and releases' })).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByRole('tab', { name: 'Bets and releases' }).press('ArrowRight');
  await expect(page.getByRole('tab', { name: 'Choices' })).toHaveAttribute('aria-selected', 'true');
  await expect(page.getByRole('combobox')).toHaveCount(0);
});

test('follows a release through a checkpoint and bet to its outcome on mobile', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const roadmap: Roadmap = {
    ...state,
    items: [
      ...state.items,
      {
        id: 'mil-check',
        title: 'Cross-browser check',
        kind: 'milestone',
        horizon: 'next',
        confidence: 'medium',
        commitment: 'planned',
        status: 'active',
        extensions: {},
      },
      {
        id: 'rel-demo',
        title: 'First public release',
        kind: 'release',
        horizon: 'next',
        confidence: 'medium',
        commitment: 'planned',
        status: 'completed',
        extensions: {},
      },
    ],
    relationships: [
      ...state.relationships,
      { from: 'rel-demo', to: 'mil-check', type: 'dependsOn' },
      { from: 'mil-check', to: 'del-html', type: 'delivers' },
    ],
  };
  await page.setContent(
    renderHtml(roadmap, {
      views: { default: 'release', order: ['context', 'outcome', 'release', 'decisions'] },
    }),
  );
  const row = page.locator('.timeline-row');
  await expect(row).toContainText('Standalone HTML');
  await expect(row).toContainText('Cross-browser check');
  await expect(row).not.toContainText('No confirmed date');
  expect(await page.evaluate<number>('document.documentElement.scrollWidth')).toBeLessThanOrEqual(
    390,
  );
  await page.getByRole('combobox', { name: 'Filter by status' }).selectOption('completed');
  await row.getByRole('button', { name: 'Increase adoption' }).click();
  await expect(page.locator('[data-item-id="out-adoption"]')).toBeFocused();
  await expect(page.locator('.lane h3')).toHaveText(['Now 1', 'Near 0', 'Next 0']);
});

test('orders upcoming bets by saved priority and links each to its outcomes', async ({ page }) => {
  const proposal = state.items[1];
  if (!proposal) throw new Error('Missing delivery fixture');
  const sample: Roadmap = {
    ...state,
    items: [
      ...state.items,
      ...(['completed', 'proposed', 'blocked'] as const).map((status) => ({
        ...proposal,
        id: 'rel-' + status,
        title: 'Release',
        kind: 'release' as const,
        status,
      })),
      ...['unranked', 'second', 'first', 'later', 'done', 'stalled'].map((id) => ({
        ...proposal,
        id,
        title: id,
        ...(id === 'second'
          ? { schedule: { precision: 'exact' as const, date: '2027-01-30', evidenceIds: [] } }
          : {}),
        status:
          id === 'stalled'
            ? ('blocked' as const)
            : id === 'done'
              ? ('completed' as const)
              : ('proposed' as const),
        horizon: id === 'later' ? ('later' as const) : ('next' as const),
      })),
    ],
    extensions: { 'rmp/strategy': { betOrder: ['done', 'first', 'second', 'later', 'stalled'] } },
    relationships: [
      { from: 'first', to: 'out-adoption', type: 'supports' },
      { from: 'rel-completed', to: 'done', type: 'dependsOn' },
      { from: 'rel-proposed', to: 'second', type: 'dependsOn' },
    ],
  };
  await page.setContent(renderHtml(sample));
  await page.locator('#tab-release').click();
  const bets = page.locator('#view-release .upcoming-bets li');
  await expect(bets).toHaveCount(5);
  await expect(page.locator('#view-release')).not.toContainText(/· (proposed|completed)/);
  await expect(page.locator('#view-release .timeline-row')).toHaveCount(1);
  await expect(bets.nth(3)).toContainText('Blocked');
  await expect(page.locator('#view-release .release-detail')).toHaveText(['done']);
  await expect(bets.locator('strong')).toHaveText([
    'first',
    'second',
    'later',
    'stalled',
    'unranked',
  ]);
  await expect(bets.locator('.bet-rank')).toHaveText(['1', '2', '3', '4', 'Unranked']);
  await expect(bets.nth(1)).toContainText('No linked outcome');
  await page.getByRole('button', { name: 'Timeline', exact: true }).click();
  await expect(page.locator('.bet-timeline time')).toHaveText('2027-01-30');
  await expect(page.locator('.bet-timeline')).toContainText('No expected end date');
  await page.getByRole('button', { name: 'Priority', exact: true }).click();
  await bets.first().getByRole('button', { name: 'Increase adoption' }).click();
  await expect(page.locator('#tab-outcome')).toHaveAttribute('aria-selected', 'true');
});
