import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';

test('编辑排序数组、导出图形并在算法间共享数据', async ({ page }) => {
  await page.goto('/#/algo/sort/bubble-sort');
  await page.getByRole('button', { name: '编辑数组' }).click();
  const editor = page.getByRole('dialog');
  await editor.getByLabel('元素值').fill('-7');
  await editor.getByText('右移').click();
  await editor.getByText('添加元素').click();
  await editor.getByText('应用数组').click();
  await expect(page.locator('#dsv-input')).toHaveValue('60, -7, 30, 10, 40, 0');
  await page.getByText('柱状图', { exact: true }).click();
  await expect(page.locator('.bar-view rect')).toHaveCount(6);
  for (const ext of ['SVG', 'PNG']) {
    await page.getByRole('button', { name: '导出画布', exact: true }).click();
    const pending = page.waitForEvent('download');
    await page.locator('.export-actions').getByText(ext).click();
    const bytes = await readFile(await (await pending).path());
    if (ext === 'SVG') expect(bytes.toString()).toContain('-7');
    else expect(bytes.subarray(1,4).toString()).toBe('PNG');
  }
  await page.goto('/#/algo/sort/quick-sort');
  await expect(page.locator('#dsv-input')).toHaveValue('60, -7, 30, 10, 40, 0');
  await page.goto('/#/algo/sort/radix-sort');
  await expect(page.locator('#dsv-input')).not.toHaveValue(/-7/);
  await page.goto('/#/algo/sort/quick-sort?input=3,2,1&step=1');
  await expect(page.locator('#dsv-input')).toHaveValue('3, 2, 1');
});

test('缩放、快捷键、倍速、主题与循环播放', async ({ page }) => {
  await page.goto('/#/algo/sort/bubble-sort?input=3,2&step=0');
  await page.getByLabel('缩小画布').click();
  await page.getByLabel('缩小画布').click();
  await expect(page.getByLabel('重置画布')).toHaveText('50%');
  await page.keyboard.press('?');
  await expect(page.getByRole('dialog', { name: '快捷键' })).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('.theme-control').click();
  await page.locator('.theme-control').click();
  const panel = page.locator('.col-center > .controls-panel');
  await panel.getByLabel('播放速度').selectOption('4');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(panel.getByLabel('播放速度')).toHaveValue('4');
  const slider = panel.getByRole('slider');
  await panel.getByLabel('循环播放').click();
  await panel.getByTitle('跳到结尾 (End)').click();
  await panel.getByTitle('上一步 (←)').click();
  await panel.getByRole('button', { name: '播放', exact: true }).click();
  await expect(slider).toHaveValue('0');
  await slider.press('ArrowRight');
  await expect(panel.locator('.primary').first()).toHaveText('播放');
  await expect(panel.locator('.event-marks button').first()).toBeAttached();
});

test('返回地图保留搜索，标题收藏可从首页打开', async ({ page }) => {
  await page.goto('/#/map');
  const search = page.getByRole('searchbox');
  await search.fill('排序');
  await page.locator('.map-operation').getByRole('button', { name: '冒泡排序', exact: true }).click();
  await page.locator('.favorite').click();
  await page.locator('.topnav').getByText('算法地图').click();
  await expect(search).toHaveValue('排序');
  await search.clear();
  await expect(page.locator('.shortcuts').filter({ hasText: '我的收藏' })).toContainText('冒泡排序');
});

test('桌面面板拖动、折叠与代码语言保留', async ({ page }) => {
  await page.setViewportSize({ width: 1500, height: 900 });
  await page.goto('/#/algo/tree/preorder');
  const left = page.locator('.col-left');
  const handle = page.locator('.splitter-left');
  await expect(handle).toBeVisible();
  const width = (await left.boundingBox())!.width;
  const { x, y } = (await handle.boundingBox())!;
  await page.mouse.move(x + 5, y + 10);
  await page.mouse.down();
  await page.mouse.move(x + 45, y + 10);
  await page.mouse.up();
  expect((await left.boundingBox())!.width).toBeGreaterThan(width);
  await page.getByLabel('收起目录').click();
  await expect(left).toBeHidden();
  await page.getByLabel('展开目录').click();
  await page.getByText('Python', { exact: true }).click();
  await page.reload();
  await expect(page.locator('.code-panel .mini.active')).toHaveText('Python');
});

test('预览点选图起点与树结点，遍历切换复用输入', async ({ page }) => {
  await page.goto('/#/algo/graph/bfs');
  await page.getByRole('button', { name: '自定义图', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.locator('.graph-preview svg').getByText('C', { exact: true }).click();
  await expect(dialog.locator('#dsv-start')).toHaveValue('C');
  await dialog.getByText('确定').click();
  await page.goto('/#/algo/graph/dfs');
  await page.getByRole('button', { name: '自定义图', exact: true }).click();
  await expect(dialog.locator('#dsv-start')).toHaveValue('C');
  await dialog.getByText('取消').click();
  await page.goto('/#/algo/tree/preorder');
  await page.getByRole('button', { name: '自定义二叉树', exact: true }).click();
  const tree = dialog.locator('#dsv-tree-level');
  await tree.fill('A, null, B');
  await dialog.locator('svg').getByText('B', { exact: true }).click();
  await expect(tree).toBeFocused();
  await page.keyboard.insertText('Z');
  await expect(tree).toHaveValue('A, null, Z');
  await dialog.getByText('确定').click();
  await page.goto('/#/algo/tree/inorder');
  await expect(page.locator('.stage-canvas')).toContainText('Z');
});
