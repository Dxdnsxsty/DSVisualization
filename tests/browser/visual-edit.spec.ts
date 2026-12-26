import { test, expect } from '@playwright/test';

test('链表插入和删除、栈和队列顺序', async ({page}) => {
  const dialog = page.getByRole('dialog');
  await page.goto('/#/algo/list/reverse');
  await page.getByText('编辑链表', {exact:true}).click();
  await dialog.locator('[data-slot="1"]').click();
  await dialog.getByText('后插结点').click();
  await dialog.getByLabel('元素值').fill('45');
  await dialog.locator('[data-slot="0"]').click();
  await dialog.getByText('删除结点').click();
  await dialog.getByText('应用数据').click();
  await expect(page.locator('#dsv-input')).toHaveValue('20, 45, 30, 40');
  for (const [slug,kind,expected] of [['stack/seq-stack','栈','3, 8, 55'],['queue/linked-queue','队','3, 6, 55']]) {
    await page.goto('/#/algo/'+slug);
    await page.getByText(kind === '栈' ? '操作栈' : '操作队列',{exact:true}).click();
    await dialog.getByRole('button',{name:'出'+kind,exact:true}).click();
    await dialog.getByLabel('元素值').fill('55');
    await dialog.getByRole('button',{name:'入'+kind,exact:true}).click();
    await dialog.getByText('应用数据').click();
    await expect(page.locator('#dsv-input')).toHaveValue(expected);
  }
});

test('树形编辑保持空孩子与子树顺序', async ({page}) => {
  await page.goto('/#/algo/tree/inorder');
  await page.getByRole('button',{name:'自定义二叉树',exact:true}).click();
  const dialog = page.getByRole('dialog');
  const field = dialog.getByLabel('层序输入');
  await field.fill('A, B, C, null, D');
  await dialog.locator('svg').getByText('C',{exact:true}).click();
  await dialog.getByLabel('孩子值').fill('E');
  await dialog.getByLabel('孩子值').press('Enter');
  await expect(dialog).toBeVisible();
  await dialog.getByText('添加右孩子').click();
  await expect(field).toHaveValue('A, B, C, null, D, null, E');
  await dialog.locator('svg').getByText('B',{exact:true}).click();
  await dialog.getByText('删除子树').click();
  await expect(field).toHaveValue('A, null, C, null, E');
});

test('画图、修改权重、删边与拖动', async ({page}) => {
  await page.goto('/#/algo/graph/dijkstra');
  await page.getByRole('button',{name:'自定义图',exact:true}).click();
  const dialog = page.getByRole('dialog');
  const vertex = (name:string) => dialog.locator('svg').getByText(name,{exact:true});
  const a = vertex('A');

  await a.scrollIntoViewIfNeeded();
  const box = (await a.boundingBox())!;
  await page.mouse.move(box.x + box.width/2, box.y + box.height/2);
  await page.mouse.down();
  await page.mouse.move(box.x + 42, box.y + 12, {steps: 5});
  await page.mouse.up();
  expect((await a.boundingBox())!.x).toBeGreaterThan(box.x+10);
  await dialog.getByText('连线 / 改权').click();
  await dialog.getByLabel('权重',{exact:true}).fill('7');
  await dialog.getByLabel('权重',{exact:true}).press('Enter');
  await expect(dialog).toBeVisible();
  for (const v of ['B','C','A','D']) await vertex(v).click();
  await expect(dialog.locator('textarea')).toHaveValue('A B 4\nB C 7\nA D 7');
  await dialog.getByText('删边',{exact:true}).click();
  await vertex('A').click();
  await vertex('B').click();
  await expect(dialog.locator('textarea')).toHaveValue('B C 7\nA D 7');
  await dialog.getByText('确定',{exact:true}).click();
  await expect(dialog).toBeHidden();
});

test('数组跨格拖动交换两端，双击编辑', async ({page}) => {
  await page.goto('/#/algo/sort/bubble-sort');
  await page.getByText('编辑数组',{exact:true}).click();
  const dialog = page.getByRole('dialog');
  const slots = dialog.locator('[data-slot]');
  await slots.first().dragTo(slots.last());
  await slots.nth(1).dblclick();
  await dialog.getByLabel('元素值').fill('99');
  await dialog.getByText('应用数组').click();
  await expect(page.locator('#dsv-input')).toHaveValue('40, 99, 30, 10, 20');
});

test('只有一个元素时，近乎有序保留原值', async ({ page }) => {
  await page.goto('/#/algo/array/sequence-delete');
  await page.locator('#dsv-input').fill('1,2,3,4,5,6,7,8,9');
  await page.getByRole('button', { name: '编辑数组' }).click();
  await expect(page.getByText('输入超过编辑器容量，请先减少元素')).toBeVisible();
  await page.locator('#dsv-input').fill('5');
  await page.locator('#dsv-parameter').fill('1');
  await page.getByRole('button', { name: '编辑数组' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByText('近乎有序').click();
  await expect(dialog.getByLabel('元素值')).toHaveValue('5');
  await dialog.getByText('应用数组').click();
  await expect(page.locator('#dsv-input')).toHaveValue('5');
});

test('回车执行入栈或入队，非法输入不会提交窗口', async ({ page }) => {
  for (const [slug, name] of [['stack/seq-stack', '操作栈'], ['queue/linked-queue', '操作队列']]) {
    await page.goto('/#/algo/' + slug);
    await page.getByRole('button', { name }).click();
    const dialog = page.getByRole('dialog');
    const field = dialog.getByLabel('元素值');
    await field.fill('9999');
    await field.press('Enter');
    await expect(dialog).toBeVisible();
    await field.fill('66');
    await field.press('Enter');
    await expect(dialog.locator('.live-line span').last()).toContainText('66');
    await expect(field).toHaveValue('');
    await dialog.getByText('取消').click();
  }
});

test('打开树或图编辑窗口立即暂停播放', async ({ page }) => {
  for (const [slug, name] of [['tree/inorder', '自定义二叉树'], ['graph/bfs', '自定义图']]) {
    await page.goto('/#/algo/' + slug);
    const button = page.getByRole('button', { name, exact: true });
    await expect(button).toBeVisible();
    await page.keyboard.press('Space');
    await expect(page.getByText('暂停', { exact: true }).first()).toBeAttached();
    await button.click();
    await expect(page.getByText('暂停', { exact: true })).toHaveCount(0);
    await page.keyboard.press('Escape');
  }
});

test('算法模块首次请求失败时保留重试入口', async ({ page }) => {
  await page.route('**/assets/AlgorithmPage-*.js', route => route.abort(), { times: 1 });
  await page.goto('/#/algo/sort/bubble-sort');
  await expect(page.getByRole('alert')).toContainText('页面加载失败');
  await page.getByRole('button', { name: '重新加载页面' }).click();
  await expect(page.locator('.stage-canvas svg').first()).toBeVisible();
});
