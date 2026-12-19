/** Moving around the app: a screen that was read before opens at once, what changed meanwhile arrives after it, and nothing old is ever kept. */
import { expect, test, type Page, type Route } from '@playwright/test';
import { admin, becomeProducer, becomeStall, cleanUp, makeFair, person, PRODUCER_HOME } from './helpers';

test.describe.configure({ mode: 'parallel' });
test.afterEach(cleanUp);
const API = '**/rest/v1/**';
const STALL_HOME = 'ירידים שמחפשים דוכנים';
const AT_ONCE = { timeout: 700 }; // the slow server below needs 2500
const slow = async (route: Route) => {
  await new Promise((r) => setTimeout(r, 2500));
  await route.continue().catch(() => {});
};
/** The tabs and the other side are read in the background once the screen is calm. */
const calm = async (page: Page) => {
  await page.waitForTimeout(600);
  await page.waitForLoadState('networkidle');
};
const tab = (page: Page, name: string) => page.locator('.tabbar').getByRole('link', { name });
const title = (page: Page, name: string | RegExp) => page.getByRole('heading', { name, level: 1 });

async function both(browser: Parameters<typeof person>[0]) {
  const me = await person(browser);
  await becomeProducer(me, 'הפקות מהיר');
  await me.page.goto('/settings');
  await me.page.getByLabel('גם וגם').check();
  await me.page.goto('/');
  await me.page.getByRole('button', { name: 'דוכן', exact: true }).click();
  await me.page.getByLabel('שם העסק').fill('דוכן מהיר');
  await me.page.getByText('תכשיטים', { exact: true }).click();
  await me.page.getByText('חיפה והצפון', { exact: true }).click();
  await me.page.getByLabel('וואטסאפ').fill('050-1111111');
  await me.page.getByRole('button', { name: 'יאללה, מתחילים' }).click();
  await expect(title(me.page, STALL_HOME)).toBeVisible();
  return me;
}

test('tabs, roles and a fair open at once on a slow connection', async ({ browser }) => {
  const me = await both(browser);
  const { page } = me;
  await makeFair(me, 'יריד מיידי');
  await page.reload();
  await title(page, STALL_HOME).waitFor();
  await calm(page);
  await page.route(API, slow);

  await tab(page, 'הירידים שלי').click();
  await expect(title(page, 'הירידים שלי')).toBeVisible(AT_ONCE);
  await tab(page, 'הודעות').click();
  await expect(title(page, 'הודעות')).toBeVisible(AT_ONCE);
  await tab(page, 'פרופיל').click();
  await expect(title(page, 'דוכן מהיר')).toBeVisible(AT_ONCE);
  await tab(page, 'בית').click();
  await expect(title(page, STALL_HOME)).toBeVisible(AT_ONCE);

  await page.getByRole('button', { name: 'מפיק', exact: true }).click();
  await expect(title(page, PRODUCER_HOME)).toBeVisible(AT_ONCE);
  await tab(page, 'הירידים שלי').click();
  await expect(page.getByText('יריד מיידי')).toBeVisible(AT_ONCE);
  await tab(page, 'בית').click();
  await page.getByRole('button', { name: 'דוכן', exact: true }).click();
  await expect(title(page, STALL_HOME)).toBeVisible(AT_ONCE);

  await page.getByRole('link', { name: 'יריד מיידי' }).click();
  await expect(title(page, 'יריד מיידי')).toBeVisible(AT_ONCE);
  await page.getByRole('link', { name: 'חזרה' }).click();
  await expect(title(page, STALL_HOME)).toBeVisible(AT_ONCE);

  // the last side that was chosen is the one that opens next time
  await page.unroute(API);
  await expect.poll(async () => (await admin.from('profiles').select('active_role').eq('id', me.userId).single()).data!.active_role).toBe('stall');
  expect(me.errors).toEqual([]);
});

test('what changed on the server meanwhile replaces what was kept', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות שינוי'), becomeStall(stall, 'דוכן שינוי')]);
  const name = `יריד לפני ${crypto.randomUUID().slice(0, 6)}`;
  const fair = await makeFair(producer, name);
  const { page } = stall;
  await page.reload();
  await page.getByText(name).waitFor();
  await calm(page);
  await tab(page, 'הודעות').click();
  await title(page, 'הודעות').waitFor();
  await admin.from('fairs').update({ title: name.replace('לפני', 'אחרי') }).eq('id', fair);
  await tab(page, 'בית').click();
  await expect(page.getByText(name.replace('לפני', 'אחרי'))).toBeVisible();
  await expect(page.getByText(name)).toHaveCount(0);

  // a fair that is gone does not stay open either
  await page.getByText(name.replace('לפני', 'אחרי')).click();
  await title(page, name.replace('לפני', 'אחרי')).waitFor();
  await page.getByRole('link', { name: 'חזרה' }).click();
  await title(page, STALL_HOME).waitFor();
  await calm(page);
  await admin.from('fairs').delete().eq('id', fair);
  await page.getByText(name.replace('לפני', 'אחרי')).click();
  await expect(title(page, STALL_HOME)).toBeVisible();
  await expect(page).toHaveURL(/\/$/);
});

test('after a change of my own, no screen shows how it was before', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות אישור'), becomeStall(stall, 'דוכן אישור')]);
  const fair = await makeFair(producer, 'יריד אישור');
  const { data: type } = await stall.db.from('stall_types').select('id').eq('fair_id', fair).order('position').limit(1).single();
  await stall.db.rpc('request_join', { p_fair: fair, p_type: type!.id });
  const { page } = producer;
  await page.goto('/my');
  await expect(page.getByRole('button', { name: /מחכה לך/ })).toHaveText(/1/);
  await calm(page);
  await page.getByRole('link', { name: /יריד אישור/ }).click();
  const seen = page.evaluate(
    () =>
      new Promise<string[]>((done) => {
        const texts: string[] = [];
        new MutationObserver(() => location.pathname === '/my' && texts.push(document.querySelector('.go')?.textContent ?? '')).observe(document.querySelector('#app')!, { childList: true, subtree: true });
        setTimeout(() => done(texts.filter(Boolean)), 5000);
      }),
  );
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect(page.getByText('טרם שולם').first()).toBeVisible();
  await page.getByRole('link', { name: 'הירידים שלי' }).first().click();
  await expect(page.getByRole('button', { name: /מחכים לך/ })).toHaveText(/0/);
  for (const text of await seen) expect(text).toContain('0');
});

test('without a connection the screens that were read stay open, and a message says so', async ({ browser }) => {
  const me = await person(browser);
  await becomeStall(me, 'דוכן מנותק');
  const { page } = me;
  await calm(page);
  await page.context().setOffline(true);
  await tab(page, 'הירידים שלי').click();
  await expect(title(page, 'הירידים שלי')).toBeVisible(AT_ONCE);
  await expect(page.locator('.toast')).toHaveText('אין חיבור לאינטרנט.');
  await expect(page.getByText('לא הצלחנו לטעון את המסך.')).toHaveCount(0);
  await page.context().setOffline(false);
});

test('a screen that was never read shows its place while it is on the way, and quick taps end on the last one', async ({ browser }) => {
  const me = await person(browser);
  await becomeStall(me, 'דוכן איטי');
  const { page } = me;
  await page.route(API, slow);
  await page.reload();
  await title(page, STALL_HOME).waitFor({ timeout: 15_000 });
  await tab(page, 'הירידים שלי').click();
  await expect(tab(page, 'הירידים שלי')).toHaveAttribute('aria-current', 'page', { timeout: 300 });
  await expect(page.getByRole('status', { name: 'טוען' })).toBeVisible(AT_ONCE);
  await expect(page.locator('.tabbar')).toBeVisible();
  await page.unroute(API);
  await title(page, 'הירידים שלי').waitFor();
  await calm(page);
  for (const name of ['בית', 'הודעות', 'פרופיל', 'הירידים שלי', 'הודעות']) await tab(page, name).dispatchEvent('click');
  await expect(title(page, 'הודעות')).toBeVisible();
  await page.waitForTimeout(800);
  await expect(title(page, 'הודעות')).toBeVisible();
  await expect(tab(page, 'הודעות')).toHaveAttribute('aria-current', 'page');
  expect(me.errors).toEqual([]);
});

test('a tap right after another one is not lost, and a double tap is still one tap', async ({ browser }) => {
  const me = await person(browser);
  await becomeStall(me, 'דוכן לחיצות');
  const { page } = me;
  await calm(page);
  const middle = async (what: ReturnType<typeof tab>) => {
    const box = (await what.boundingBox())!;
    return [box.x + box.width / 2, box.y + box.height / 2] as const;
  };
  const [fairs, home, search] = [await middle(tab(page, 'הירידים שלי')), await middle(tab(page, 'בית')), await middle(page.getByPlaceholder('שם יריד או עיר'))];

  await page.mouse.click(...fairs);
  await page.waitForTimeout(60);
  await page.mouse.click(...home);
  await expect(title(page, STALL_HOME)).toBeVisible(AT_ONCE);
  await page.waitForTimeout(600);
  await page.mouse.click(...fairs);
  await title(page, 'הירידים שלי').waitFor();
  await page.waitForTimeout(600);
  await page.mouse.click(...home);
  await page.waitForTimeout(60);
  await page.mouse.click(...search);
  await expect(page.getByPlaceholder('שם יריד או עיר')).toBeFocused();

  await page.waitForTimeout(600);
  await page.locator('a.card').first().evaluate((a) => a.scrollIntoView({ block: 'center' })); // a small screen hides it behind the tabs
  const card = await middle(page.locator('a.card').first());
  await page.mouse.click(...card);
  await page.waitForTimeout(60);
  await page.mouse.click(...card); // the same spot on the next screen
  await expect(page).toHaveURL(/\/fair\/\d+$/);
  await page.waitForTimeout(700);
  await expect(page).toHaveURL(/\/fair\/\d+$/);
  expect(me.errors).toEqual([]);
});
