/** What moves: sheets that can be pulled down, cards that follow the finger, and nothing that travels for people who asked for less. */
import { expect, test, type Page } from '@playwright/test';
import { becomeProducer, becomeStall, cleanUp, makeFair, person } from './helpers';

test.afterEach(cleanUp);
const leaving = (page: Page) => page.locator('[data-leaving]');
const settled = (page: Page) => page.waitForFunction(() => document.getAnimations().every((a) => !(a instanceof CSSTransition)));

test('a sheet follows the finger, returns when let go early, and closes when pulled or flicked @touch @phone', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות תנועה'), becomeStall(stall, 'דוכן תנועה')]);
  const { page } = stall;
  await page.goto(`/fair/${await makeFair(producer, 'יריד תנועה')}`);
  const ask = page.getByRole('button', { name: 'בקשה להצטרף' });
  const sheet = page.locator('.sheet');
  const open = async () => {
    await ask.click();
    await settled(page);
    const box = (await page.locator('.sheet-head').boundingBox())!;
    const height = (await sheet.boundingBox())!.height;
    return { x: box.x + box.width - 40, y: box.y + 20, height };
  };

  // a small pull, held still, then let go: it comes back to its place
  let at = await open();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y + 60, { steps: 4 });
  expect((await page.locator('.sheet-head').boundingBox())!.y).toBeCloseTo(at.y - 20 + 60, 0); // exactly under the finger
  await page.waitForTimeout(120);
  await page.mouse.up();
  await settled(page);
  expect((await page.locator('.sheet-head').boundingBox())!.y).toBeCloseTo(at.y - 20, 0);
  await expect(page.getByRole('dialog')).toBeVisible();

  // more than 40% of the way
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x, at.y + at.height * 0.5, { steps: 6 });
  await page.waitForTimeout(120);
  await page.mouse.up();
  await expect(sheet).toHaveCount(0);

  // a short, fast flick
  at = await open();
  await expect(async () => {
    await settled(page); // on a busy computer the mouse may be too slow for a flick, and the sheet comes back
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    await page.mouse.move(at.x, at.y + 70, { steps: 2 });
    await page.mouse.up();
    await expect(sheet).toHaveCount(0, { timeout: 1500 });
  }).toPass({ timeout: 15_000 });

  // opened and closed at once, again and again: one clean page at the end, and the button still works
  for (let i = 0; i < 4; i++) {
    await page.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent!.includes('בקשה להצטרף'))!.click());
    await expect(page.locator('.sheet:not([data-leaving] *)')).toHaveCount(1);
    await page.keyboard.press('Escape');
  }
  await expect(sheet).toHaveCount(0);
  await expect(page.locator('html')).not.toHaveClass(/sheet-open/);
  await open();
  await expect(sheet).toHaveCount(1);
  for (const x of [producer, stall]) expect(x.errors).toEqual([]);
});

test('on a wide screen a panel stands in the middle, stays there, and closes from outside @wide', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות רוחב');
  const { page } = producer;
  await page.goto(`/manage/${await makeFair(producer, 'יריד רוחב')}/page`);
  await page.getByRole('button', { name: 'ביטול היריד' }).click();
  await settled(page);
  const sheet = page.locator('.sheet');
  const { width, height } = page.viewportSize()!;
  const box = (await sheet.boundingBox())!;
  expect(Math.abs(box.x + box.width / 2 - width / 2)).toBeLessThan(10);
  expect(Math.abs(box.y + box.height / 2 - height / 2)).toBeLessThan(10);

  const head = (await page.locator('.sheet-head').boundingBox())!;
  await page.mouse.move(head.x + head.width - 40, head.y + 20);
  await page.mouse.down();
  await page.mouse.move(head.x + head.width - 40, head.y + 220, { steps: 4 });
  expect((await sheet.boundingBox())!.y).toBeCloseTo(box.y, 0);
  await page.mouse.up();
  await expect(sheet).toHaveCount(1);

  await page.waitForTimeout(550);
  await page.mouse.click(8, 8);
  await expect(sheet).toHaveCount(0);
  expect(producer.errors).toEqual([]);
});

test('a card and a map stall are dragged by the finger and land where they were dropped @touch', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות גרירה');
  const blocks = ['ראשון', 'שני', 'שלישי'].map((title, i) => ({ id: `b${i}`, type: 'text', title, text: 'x' }));
  const fair = await makeFair(producer, 'יריד גרירה', { blocks: [...blocks, { id: 'b9', type: 'types' }] });
  const { page } = producer;
  await page.goto(`/fair/${fair}/edit/page`);
  const item = (i: number) => page.locator(`[data-item="${i}"]`);
  const grip = (await item(0).locator('[data-grip]').boundingBox())!;
  const step = (await item(1).boundingBox())!.y - (await item(0).boundingBox())!.y;
  const [x, y] = [grip.x + 20, grip.y + 20];
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + step * 2 + 10, { steps: 12 });
  expect((await page.locator('.is-dragging').boundingBox())!.y + 0).toBeCloseTo((await page.locator('[data-blocks]').boundingBox())!.y + step * 2 + 10, -1);
  await page.mouse.up();
  await expect(page.locator('[data-item] .heading')).toHaveText(['שני', 'שלישי', 'ראשון', 'גודלי דוכנים']);
  await expect(page.locator('.is-dragging')).toHaveCount(0);

  await page.goto(`/manage/${fair}/map/edit`);
  await page.getByRole('button', { name: 'דוכן S' }).click();
  const spot = page.getByRole('button', { name: 'מקום 1' });
  await spot.scrollIntoViewIfNeeded();
  const from = (await spot.boundingBox())!;
  await page.mouse.move(from.x + 8, from.y + 6);
  await page.mouse.down();
  await page.mouse.move(from.x + 8 + 83, from.y + 6 + 57, { steps: 5 });
  const held = (await spot.boundingBox())!;
  expect([held.x - from.x, held.y - from.y].map(Math.round)).toEqual([83, 57]); // free under the finger
  await page.mouse.up();
  const halfMetre = (await page.locator('.map').boundingBox())!.width / 20 / 2;
  await expect.poll(async () => Math.abs((await spot.boundingBox())!.x - from.x - 83)).toBeLessThan(halfMetre / 2 + 1); // then the nearest half metre
  expect(producer.errors).toEqual([]);
});

test('only what has just changed moves: the new message and the status, never the history', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות שקט'), becomeStall(stall, 'דוכן שקט')]);
  const fair = await makeFair(producer, 'יריד שקט');
  const { data: types } = await stall.db.from('stall_types').select('id').eq('fair_id', fair).order('position');
  const asked = await stall.db.rpc('request_join', { p_fair: fair, p_type: types![0]!.id, p_answers: [], p_photos: [], p_note: 'שלום' });
  expect(asked.error).toBeNull();

  const { page } = producer;
  await page.goto(`/request/${asked.data.id}`);
  const state = page.locator('[data-state]');
  await expect(state).toHaveText('בקשה חדשה');
  await page.evaluate(() => {
    const seen: string[] = ((window as unknown as { moved: string[] }).moved = []);
    const real = Element.prototype.animate;
    Element.prototype.animate = function (...args) {
      seen.push(this.textContent!.trim());
      return real.apply(this, args);
    };
  });
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect(state).toHaveText('טרם שולם');
  await expect.poll(() => page.evaluate(() => (window as unknown as { moved: string[] }).moved)).toEqual(['טרם שולם']);

  await page.goto(`/manage/${fair}`);
  await page.getByRole('link', { name: /דוכן שקט/ }).click();
  await page.getByRole('link', { name: "צ'אט" }).click();
  await expect(page.locator('.msg')).toContainText('שלום');
  await expect(page.locator('.is-fresh')).toHaveCount(0);
  await page.getByLabel('הודעה', { exact: true }).fill('נתראה ביריד');
  await page.getByRole('button', { name: 'שליחה' }).click();
  await expect(page.locator('.is-fresh')).toHaveCount(1);
  await expect(page.locator('.is-fresh')).toContainText('נתראה ביריד');
  for (const x of [producer, stall]) expect(x.errors).toEqual([]);
});

test('less motion: a sheet only fades, and never slides @touch', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות רוגע');
  const fair = await makeFair(producer, 'יריד רוגע');
  const { page } = producer;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`/manage/${fair}/page`);
  await expect(page.getByRole('button', { name: 'ביטול היריד' })).toBeVisible();
  const moving = await page.evaluate(async () => {
    [...document.querySelectorAll('button')].find((b) => b.textContent!.includes('ביטול היריד'))!.click();
    await new Promise(requestAnimationFrame);
    const names = document.getAnimations().map((a) => (a as CSSTransition).transitionProperty);
    return { names, transform: getComputedStyle(document.querySelector('.sheet')!).transform };
  });
  expect(moving).toEqual({ names: expect.arrayContaining(['opacity']), transform: 'none' });
  expect(moving.names).not.toContain('transform');
  await page.keyboard.press('Escape');
  await expect(leaving(page)).toHaveCount(0);
});
