/** No screen is wider than the phone, and the sample data looks right on every one of them. */
import { expect, test } from '@playwright/test';
import { admin, becomeProducer, becomeStall, cleanUp, daysAhead, expectFits, fillStall, makeFair, person } from './helpers';

test.afterAll(cleanUp);
const SHOTS = process.env.SHOTS;

test('every screen fits @layout', async ({ browser }, info) => {
  const me = await person(browser);
  const { page } = me;
  const visit = async (path: string, name: string) => {
    await page.goto(path);
    await page.locator('main h1, main h2').first().waitFor();
    await expectFits(page);
    if (SHOTS) await page.screenshot({ path: `${SHOTS}/${info.project.name}-${name}.png` });
  };
  await expectFits(page);
  await becomeProducer(me, 'הפקות עם שם ארוך במיוחד לבדיקה');
  const fair = await makeFair(me, 'יריד עם שם ארוך מאוד כדי לבדוק שהוא יורד שורה');
  const { data: winter } = await admin.from('fairs').select('id').eq('title', 'יריד החורף בחצר').eq('is_sample', true).single();

  await visit('/', 'producer-home');
  await visit('/my', 'producer-fairs');
  await visit('/chats', 'chats');
  await visit('/profile', 'producer-profile');
  await visit('/profile/edit', 'producer-edit');
  await visit('/settings', 'settings');
  await visit(`/manage/${fair}`, 'manage');
  await visit(`/manage/${fair}/map`, 'manage-map');
  await visit(`/manage/${fair}/map/edit`, 'map-edit');
  await visit(`/manage/${fair}/page`, 'manage-page');
  for (const step of ['details', 'page', 'questions', 'publish']) await visit(`/fair/${fair}/edit/${step}`, `edit-${step}`);
  await visit(`/fair/${winter!.id}`, 'fair-as-producer');

  await page.goto('/settings');
  await page.getByLabel(/^גם וגם/).check();
  await expect(page.locator('.toast')).toHaveText('התפקיד עודכן'); // leaving the page earlier cuts the save off
  await page.goto('/');
  await page.getByRole('button', { name: 'דוכן', exact: true }).click();
  await fillStall(page, 'דוכן עם שם ארוך מאוד מאוד', 'תכשיטים', ['חיפה והצפון'], '0501234567');
  await page.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' }).waitFor();
  await visit('/', 'stall-home');
  await visit(`/fair/${winter!.id}`, 'fair-as-stall');
  await page.getByRole('button', { name: 'בקשה להצטרף' }).click();
  await page.getByRole('dialog').waitFor();
  await expectFits(page);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await visit('/my', 'stall-fairs');
  await visit('/profile', 'stall-profile');
  await visit('/profile/edit', 'stall-edit');
  expect(me.errors).toEqual([]);
});

test('turned on its side: what was typed stays, and the panel scrolls instead of squeezing what is in it @layout', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות סיבוב'), becomeStall(stall, 'דוכן סיבוב')]);
  const [paid, open] = [await makeFair(producer, 'יריד לתשלום'), await makeFair(producer, 'יריד פתוח')];
  const pay = await producer.db.from('fair_private').insert({ fair_id: paid, pay_app: 'both', pay_phone: '0533333333', pay_text: 'או במזומן ביום היריד', pay_due: daysAhead(10) });
  expect(pay.error).toBeNull();
  const { data: types } = await stall.db.from('stall_types').select('id').eq('fair_id', paid).order('position');
  const asked = await stall.db.rpc('request_join', { p_fair: paid, p_type: types![0]!.id, p_answers: [], p_photos: [], p_note: '' });
  expect((await producer.db.rpc('answer', { p_id: asked.data.id, p_approve: true })).error).toBeNull();

  const { page } = stall;
  const upright = page.viewportSize()!;
  const low = { width: Math.max(upright.width, upright.height), height: 340 };
  const cut = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[role=dialog], [role=dialog] *:not(textarea, input, svg, svg *)')]
        .filter((e) => getComputedStyle(e).overflowY === 'hidden' && e.scrollHeight > e.clientHeight + 2)
        .map((e) => e.textContent!.trim()),
    );
  await page.goto('/my');
  await page.locator('[data-do=pay]').click();
  await expect(page.getByRole('dialog')).toContainText('0533333333');
  for (const size of [low, upright, low]) {
    await page.setViewportSize(size);
    expect(await cut()).toEqual([]);
    await expectFits(page);
  }
  await page.getByRole('button', { name: 'שילמתי' }).scrollIntoViewIfNeeded();
  await expect(page.getByRole('button', { name: 'שילמתי' })).toBeInViewport({ ratio: 1 });

  await page.setViewportSize(upright);
  await page.goto(`/fair/${open}`);
  await page.getByRole('button', { name: 'בקשה להצטרף' }).click();
  const note = page.getByLabel(/הודעה למפיק/);
  await note.fill('נכתב לפני הסיבוב');
  for (const size of [low, upright]) {
    await page.setViewportSize(size);
    await expect(note).toHaveValue('נכתב לפני הסיבוב');
    await expectFits(page);
  }
  for (const x of [producer, stall]) expect(x.errors).toEqual([]);
});

test('the bar of a fair fits on a small phone, whatever happens between the two @layout', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות פס'), becomeStall(stall, 'דוכן פס')]);
  const { page } = stall;
  await page.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' }).waitFor();
  const size = page.viewportSize()!;
  if (size.width < 600) await page.setViewportSize({ width: 320, height: 640 });
  const { data: me } = await stall.db.from('stalls').select('id').eq('owner_id', stall.userId).single();
  const prices = { price: 1250 };
  const look = async (fair: number, text: string | RegExp) => {
    await page.goto(`/fair/${fair}`);
    await expect(page.locator('.bar')).toContainText(text);
    await expectFits(page);
    // The end of the page is not hidden behind the bar. Measured in one go: the news of what just happened may redraw the page
    const hidden = () =>
      page.evaluate(() => {
        scrollTo(0, document.documentElement.scrollHeight);
        const [end, bar] = [document.querySelector('main > :last-child'), document.querySelector('.bar')];
        return end && bar ? end.getBoundingClientRect().bottom - bar.getBoundingClientRect().top : Infinity;
      });
    await expect.poll(hidden).toBeLessThanOrEqual(1);
  };
  const fair = await makeFair(producer, 'יריד פס');
  expect((await producer.db.from('stall_types').update(prices).eq('fair_id', fair).select('id')).error).toBeNull();
  const { data: types } = await stall.db.from('stall_types').select('id').eq('fair_id', fair).order('position');
  await look(fair, 'בקשה להצטרף');
  const asked = await stall.db.rpc('request_join', { p_fair: fair, p_type: types![0]!.id, p_answers: [], p_photos: [], p_note: '' });
  await look(fair, 'הבקשה נשלחה');
  expect((await producer.db.rpc('answer', { p_id: asked.data.id, p_approve: true })).error).toBeNull();
  await look(fair, 'לתשלום');
  await expect(page.getByRole('button', { name: /^לתשלום/ })).toBeInViewport({ ratio: 1 });
  expect((await producer.db.rpc('set_payment', { p_id: asked.data.id, p_payment: 'paid' })).error).toBeNull();
  await look(fair, 'שיחה');

  const invited = await makeFair(producer, 'יריד עם הזמנה');
  expect((await producer.db.rpc('invite_stall', { p_fair: invited, p_stall: me!.id, p_note: '' })).error).toBeNull();
  await look(invited, 'הוזמנת');
  expect((await producer.db.from('stall_types').update({ sold_out: true }).eq('fair_id', invited).select('id')).error).toBeNull();
  await look(invited, 'אזלו');
  await producer.page.setViewportSize(page.viewportSize()!);
  await producer.page.goto(`/fair/${fair}`);
  await producer.page.locator('.bar').waitFor();
  await expectFits(producer.page);
  for (const x of [producer, stall]) expect(x.errors).toEqual([]);
});

test('Safari shows an hour as 10:30, not as 30:10 @layout', async ({ browser, browserName }) => {
  test.skip(browserName !== 'webkit', 'only Safari turns the parts around');
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות שעון');
  const { page } = producer;
  await page.goto(`/fair/${await makeFair(producer, 'יריד שעון', { start_time: '10:30' })}/edit/details`);
  const field = page.locator('input[type=time]').first();
  await field.scrollIntoViewIfNeeded();
  await expect(field).toHaveValue('10:30');
  // What is drawn on the left is the hour: pressing it and typing changes the hour, not the minutes
  const left = await field.evaluate((e) => {
    const style = getComputedStyle(e);
    const pen = document.createElement('canvas').getContext('2d')!;
    pen.font = style.font;
    return e.clientWidth - parseFloat(style.paddingRight) - pen.measureText('10:30').width;
  });
  await field.click({ position: { x: left + 6, y: 20 } });
  await page.keyboard.type('07');
  await expect(field).toHaveValue('07:30');
  expect(producer.errors).toEqual([]);
});
