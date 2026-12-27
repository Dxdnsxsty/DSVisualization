import { expect, test } from '@playwright/test';

test('红黑树双旋、输入复用、删除根结点与空树', async ({page}) => {
  await page.goto('/#/algo/tree/rb-insert');
  await page.locator('.tree-presets select').selectOption('LR · 先左后右');
  const canvas = page.locator('.stage-canvas');
  const finish = page.locator('.col-center > .controls-panel').getByTitle('跳到结尾 (End)');
  await finish.click();
  await expect(canvas.locator('[data-rb-color=red]')).toHaveCount(2);
  await expect(canvas.locator('[data-rb-color=black] + text')).toHaveText('20');
  await page.locator('.operation-switch').getByText('红黑树 · 删除').click();
  await expect(page.locator('#dsv-input')).toHaveValue('30, 10, 20');
  await page.locator('.tree-presets select').selectOption('删除根结点');
  await finish.click();
  await expect(canvas.locator('text')).toHaveText(['25','10','30','40']);
  await page.locator('#dsv-input').fill('7');
  await page.locator('#dsv-parameter').fill('7');
  await page.getByRole('button',{name:'生成动画'}).click();
  await finish.click();
  await expect(canvas).toContainText('NIL');
});

test('并查集按编号压缩路径并校验合并对', async ({page}) => {
  await page.goto('/#/algo/tree/union-find');
  const parents = page.locator('.aux-cell[data-index]');
  await expect(parents).toHaveText(['1','2','3','4','5','6','7','8']);
  await page.locator('.col-center > .controls-panel').getByTitle('跳到结尾 (End)').click();
  await expect(parents).toHaveText(['1','1','1','3','1','5','1','1']);
  await page.locator('#dsv-input').fill('4,1,2,3');
  await page.locator('#dsv-parameter').fill('2');
  await page.getByRole('button',{name:'生成动画'}).click();
  await expect(page.getByRole('alert')).toContainText('合并操作需要成对的编号');
  await page.getByRole('button',{name:'分组合并',exact:true}).click();
  await expect(parents).toHaveCount(6);
});

test('AVL 案例切换与平衡状态', async ({page}) => {
  await page.goto('/#/algo/tree/avl-insert');
  await page.locator('.tree-presets select').selectOption('RL · 先右后左');
  await expect(page.locator('#dsv-input')).toHaveValue('10, 30, 20');
  await page.locator('.col-center > .controls-panel').getByTitle('跳到结尾 (End)').click();
  await expect(page.locator('.tree-status')).toContainText('树高 · 2');
  await expect(page.locator('.tree-status')).toContainText('已平衡');
  await expect(page.locator('.stage-canvas text').filter({hasText:'bf=0'})).toHaveCount(3);
});

test('红黑树综合案例连续删除与重新生成', async ({page}) => {
  await page.goto('/#/algo/tree/rb-delete');
  const select = page.locator('.tree-presets select');
  await select.selectOption('综合案例');
  await expect(page.locator('#dsv-parameter')).toHaveValue('2, 2, 6, 10, 4, 12, 5, 8, 9, 3, 1, 11, 7');
  await page.getByRole('button',{name:'生成动画'}).click();
  await expect(select).toHaveValue('综合案例');
  const finish = page.locator('.col-center > .controls-panel').getByTitle('跳到结尾 (End)');
  await finish.click();
  await expect(page.locator('.stage-canvas')).toContainText('NIL');
  await page.locator('#dsv-input').fill('5, 1, 7');
  await page.locator('#dsv-parameter').fill('1, 7');
  await page.getByRole('button',{name:'生成动画'}).click();
  await finish.click();
  await expect(page.locator('.stage-canvas text')).toHaveText(['5']);
});
