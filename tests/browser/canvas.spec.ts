import { expect, test } from '@playwright/test';

test('冒泡交换和回退沿相反方向运动，下标保持原位', async ({ page }) => {
  await page.goto('/#/algo/sort/bubble-sort?input=9,2,5&step=2');
  const cells = page.locator('[data-cell]');
  await expect(cells).toHaveText(['9', '2', '5']);
  for (const key of ['ArrowRight', 'ArrowLeft']) {
    const motion = await page.evaluate(async key => {
      document.body.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      await new Promise(requestAnimationFrame);
      return Array.from(document.querySelectorAll('[data-cell]')).flatMap(el =>
        el.getAnimations().map(a => {
          const frames = (a.effect as KeyframeEffect).getKeyframes();
          return [el.textContent, new DOMMatrix(String(frames[Math.floor(frames.length / 2)].transform)).m42];
        }));
    }, key);
    expect(motion).toHaveLength(2);
    expect(motion.find(([value]) => value === '9')?.[1]).toBe(key === 'ArrowRight' ? -26 : 26);
    await expect(page.locator('[data-cell] + text')).toHaveText(['0', '1', '2']);
  }
});

test('画布缩放、拖动和复位不改变播放步骤', async ({ page }) => {
  await page.goto('/#/algo/sort/bubble-sort');
  const canvas = page.locator('.stage-canvas');
  const reset = page.getByRole('button', { name: '重置画布' });
  await page.getByRole('button', { name: '放大画布' }).click();
  await expect(reset).toHaveText('125%');
  await canvas.scrollIntoViewIfNeeded();
  const box = (await canvas.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.keyboard.down('Shift');
  await page.mouse.wheel(0, -100);
  await page.keyboard.up('Shift');
  await expect(reset).toHaveText('150%');
  const before = await canvas.evaluate(el => el.scrollLeft);
  await page.mouse.down();
  await page.mouse.move(x - 45, y, { steps: 5 });
  await page.mouse.up();
  expect(await canvas.evaluate(el => el.scrollLeft)).toBeGreaterThan(before);
  await page.mouse.dblclick(x, y);
  await expect(reset).toHaveText('100%');
  await expect(page.getByRole('slider')).toHaveValue('0');
  expect(await canvas.evaluate(el => el.scrollLeft)).toBe(0);
});

test('高速播放缩短过渡，跨步和减少动态效果时立即定位', async ({ page }) => {
  await page.goto('/#/algo/sort/bubble-sort');
  const canvas = page.locator('.stage-canvas');
  await expect(canvas).toBeVisible();
  await page.keyboard.press('4');
  await page.keyboard.press('ArrowRight');
  await expect(canvas).toHaveCSS('--move-time', '150ms');
  await page.keyboard.press('End');
  await expect(canvas).toHaveCSS('--move-time', '0ms');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('ArrowLeft');
  await expect(canvas).toHaveCSS('--move-time', '0ms');
});
