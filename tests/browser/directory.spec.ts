import { expect, test } from '@playwright/test';
import { algorithms } from '../../src/algorithms/registry';
import { topics } from '../../src/engine/directory';

test('每个演示恰好属于一个结构入口', () => {
  const slugs = topics.flatMap(topic => topic.families.flatMap(f => f.items.map(a => a.slug)));
  expect(slugs.sort()).toEqual(algorithms.map(a => a.slug).sort());
});

test('全部展开与教材章节各自保持统一的卡片尺寸和底部对齐', async ({ page }) => {
  for (const view of ['all', 'chapters']) {
    await page.goto('/#/map?view=' + view);
    const cards = page.locator('.map-operation');
    await expect(cards).toHaveCount(algorithms.length);
    const sizes = await cards.evaluateAll(elements => elements.map(el => {
      const box = el.getBoundingClientRect();
      const meta = el.querySelector('.card-meta')!.getBoundingClientRect();
      return [Math.round(box.width), box.height, box.bottom - meta.bottom].join('/');
    }));
    expect(new Set(sizes).size).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  }
});

test('分类、收藏、操作、最近访问与教材视图', async ({ page }) => {
  await page.goto('/#/map');
  await expect(page.locator('.topic-card')).toHaveCount(8);
  await expect(page.locator('.algo-card')).toHaveCount(0);
  await page.getByLabel('筛选类型').selectOption('advanced');
  await expect(page.locator('.algo-card').filter({ hasText: 'AVL' })).toHaveCount(1);
  await page.getByLabel('筛选类型').selectOption('');
  await expect(page.locator('.topic-card')).toHaveCount(8);
  await page.locator('.topic-card').filter({ hasText: '树形结构' }).click();
  await expect(page).toHaveURL(/view=trees/);
  const bst = page.locator('.algo-card').filter({ hasText: '二叉搜索树' });
  await expect(bst.locator('.map-operation')).toHaveCount(2);
  await bst.getByRole('button', { name: '收藏 · 二叉排序树 · 查找' }).click();
  await bst.getByRole('button', { name: '二叉排序树 · 插入', exact: true }).click();
  await page.locator('.operation-switch').getByText('二叉排序树 · 查找').click();
  await expect(page).toHaveURL(/algo\/tree\/bst-search/);
  await page.locator('.topnav').getByText('算法地图').click();
  await expect(page).toHaveURL(/map\?view=trees/);
  await page.getByRole('button', { name: '全部分类' }).click();
  await expect(page.locator('.topic-card')).toHaveCount(8);
  await page.reload();
  await expect(page.locator('.shortcuts').filter({ hasText: '我的收藏' })).toContainText('二叉排序树 · 查找');
  await expect(page.locator('.shortcuts').filter({ hasText: '最近访问' })).toContainText('二叉排序树 · 插入');
  await page.getByRole('button', { name: '全部展开' }).click();
  await expect(page.locator('.map-operation')).toHaveCount(algorithms.length);
  await page.getByRole('button', { name: '教材章节' }).click();
  await expect(page.locator('.map-section')).toHaveCount(9);
  await expect(page.locator('.map-operation')).toHaveCount(algorithms.length);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

test('目录按当前结构展开，搜索跨分类并可清除', async ({ page }) => {
  await page.goto('/#/algo/tree/bst-insert');
  const tab = page.locator('.mobile-tabs').getByText('目录');
  await expect(tab).toBeAttached();
  if (await tab.isVisible()) await tab.click();
  const nav = page.locator('.catalog');
  await expect(nav.locator('[aria-expanded=true]')).toHaveCount(2);
  await nav.getByRole('button', { name: '全部展开' }).click();
  await expect(nav.locator('.cat-item')).toHaveCount(algorithms.length);
  await nav.getByRole('button', { name: '全部收起' }).click();
  await expect(nav.locator('.cat-item')).toHaveCount(0);
  await nav.getByRole('button', { name: '全部展开' }).click();
  await nav.locator('input').fill('bfs');
  await expect(nav.locator('.catalog-toggle')).toBeDisabled();
  await expect(nav.locator('.cat-item')).toHaveCount(1);
  await nav.locator('input').fill('');
  await expect(nav.locator('[aria-current]')).toContainText('二叉排序树 · 插入');
});
