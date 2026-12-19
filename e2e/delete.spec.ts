/** Deleting an account from the settings: what goes, what stays, and what the other side hears. */
import { expect, test, type Page } from '@playwright/test';
import { admin, becomeProducer, becomeStall, cleanUp, expectFits, makeFair, person, type Person } from './helpers';

test.describe.configure({ mode: 'parallel' });
test.afterEach(cleanUp);

const SHOTS = process.env.SHOTS;
const shot = async (page: Page, name: string) => {
  if (!SHOTS) return;
  await page.waitForTimeout(700); // the panel has finished sliding in
  await page.screenshot({ path: `${SHOTS}/${test.info().project.name}-${name}.png` });
};
const must = async <T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> => {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
};
const dialog = (page: Page) => page.locator('[role=dialog]:not([data-leaving] *):not([data-leaving])');
const remove = (page: Page) => page.getByRole('button', { name: 'מחיקת החשבון' });
const forever = (page: Page) => dialog(page).getByRole('button', { name: 'מחיקה לתמיד' });
const exists = async (who: Person) => !!(await admin.auth.admin.getUserById(who.userId)).data.user;
/** Signing out of an account that is already gone is refused by the server, and the browser writes that down. */
const faults = (who: Person) => who.errors.filter((e) => !/status of 403/.test(e));

async function pair(browser: Parameters<typeof person>[0], name: string) {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, `הפקות ${name}`), becomeStall(stall, `דוכן ${name}`)]);
  await stall.page.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' }).waitFor();
  return { producer, stall, p: producer.page, s: stall.page };
}
async function approved(producer: Person, stall: Person, fair: number): Promise<number> {
  const [type] = await must(stall.db.from('stall_types').select('id').eq('fair_id', fair).order('position'));
  const { id } = await must(stall.db.rpc('request_join', { p_fair: fair, p_type: type!.id }));
  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  return id;
}

test('a stall deletes its account: the pictures go, and the producer keeps a notice @layout', async ({ browser }) => {
  const { producer, stall, p, s } = await pair(browser, 'נפרד');
  const fair = await makeFair(producer, 'יריד פרידה');
  const id = await approved(producer, stall, fair);
  await must(stall.db.rpc('set_payment', { p_id: id, p_payment: 'reported' }));
  await s.goto('/profile/edit');
  await s.locator('[data-photos] input[type=file]').setInputFiles(['public/photos/v1-1.jpg', 'public/photos/v1-2.jpg']);
  await expect(s.locator('[data-photos] img')).toHaveCount(2);
  await s.getByRole('button', { name: 'שמירת השינויים' }).click();
  await s.getByRole('heading', { name: 'דוכן נפרד' }).waitFor();
  const { photos } = await must(admin.from('stalls').select('photos').eq('owner_id', stall.userId).single());
  expect(photos).toHaveLength(2);

  await p.goto(`/chat/${id}`); // the producer is in the middle of the conversation
  await p.getByLabel('הודעה', { exact: true }).fill('מתי תגיעו');

  await s.getByRole('link', { name: 'הגדרות' }).click();
  await expectFits(s);
  await remove(s).click();
  await expect(dialog(s)).toContainText(/ההשתתפות שלך ביריד .*יריד פרידה.* תתבטל, והמפיק יקבל הודעה/);
  await expect(dialog(s)).toContainText('אם מגיע לך החזר כספי');
  await expect(dialog(s)).not.toContainText('הירידים,');
  await expectFits(s);
  await shot(s, 'delete-confirm');
  await s.keyboard.press('Escape');
  await expect(dialog(s)).toHaveCount(0);
  expect(await exists(stall)).toBe(true);

  await remove(s).click();
  await forever(s).click();
  await expect(s.getByRole('button', { name: 'התחברות עם גוגל' })).toBeVisible();
  await expect(s.locator('.toast')).toHaveText('החשבון נמחק');
  expect(await exists(stall)).toBe(false);
  expect(await must(admin.from('stalls').select('id').eq('owner_id', stall.userId))).toEqual([]);
  expect(await must(admin.storage.from('stall-photos').list(stall.userId))).toEqual([]);
  for (const url of photos as string[]) expect((await fetch(url)).ok).toBe(false);
  await s.goto('/settings');
  await expect(s.getByRole('button', { name: 'התחברות עם גוגל' })).toBeVisible();

  // The conversation closes by itself, and the list says why
  await expect(p).toHaveURL('/chats');
  const notice = p.getByRole('link', { name: /דוכן נפרד/ });
  await expect(notice).toContainText('הדוכן מחק את החשבון, וההשתתפות שלו בוטלה.');
  await expect(notice).toContainText('הוא דיווח ששילם');
  await expectFits(p);
  await shot(p, 'delete-notice');
  await p.goto('/'); // it was read there, so nothing is waiting any more
  await expect(p.locator('[data-unread] .badge')).toHaveCount(0);
  await p.goto('/chats');
  await expect(notice).toBeVisible();
  await notice.click();
  await expect(p).toHaveURL(`/manage/${fair}`);
  for (const who of [producer, stall]) expect(faults(who)).toEqual([]);
});

test('a producer cancels the open fair first, and its stalls keep the news @layout', async ({ browser }) => {
  const { producer, stall, p, s } = await pair(browser, 'סוגר');
  const fair = await makeFair(producer, 'יריד אחרון');
  await approved(producer, stall, fair);
  await p.goto('/settings');
  await remove(p).click();
  await expect(dialog(p)).toContainText('קודם מבטלים את היריד');
  await expect(forever(p)).toHaveCount(0);
  await expectFits(p);
  await shot(p, 'delete-cancel-first');
  await dialog(p).getByRole('link', { name: /יריד אחרון/ }).click();
  await expect(p).toHaveURL(`/manage/${fair}/page`);
  await p.getByRole('button', { name: 'ביטול היריד' }).click();
  await dialog(p).getByRole('button', { name: 'ביטול היריד' }).click();
  await expect(p.getByText('היריד בוטל ונשמר בהיסטוריה')).toBeVisible();

  await p.goto('/settings');
  await remove(p).click();
  await expect(dialog(p)).toContainText('הירידים,');
  await forever(p).click();
  await expect(p.getByRole('button', { name: 'התחברות עם גוגל' })).toBeVisible();
  expect(await exists(producer)).toBe(false);
  expect(await must(admin.from('fairs').select('id').eq('id', fair))).toEqual([]);

  await s.goto('/');
  await expect(s.locator('[data-unread] .badge')).toHaveText('1');
  await s.getByRole('link', { name: 'הודעות' }).click();
  await expect(s.getByText('היריד בוטל, והמפיק מחק את החשבון.')).toBeVisible();
  await expect(s.getByText('יריד אחרון')).toBeVisible();
  await expect(s.locator('[data-unread] .badge')).toHaveCount(0);
  await expectFits(s);
  await shot(s, 'delete-fair-gone');
  await s.goto(`/fair/${fair}`); // an old link
  await expect(s.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' })).toBeVisible();
  for (const who of [producer, stall]) expect(faults(who)).toEqual([]);
});

test('when the pictures cannot be deleted the account stays, and a fair opened meanwhile stops it', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות תקלה');
  const { page } = producer;
  const path = `${producer.userId}/${crypto.randomUUID()}.jpg`;
  await must(producer.db.storage.from('stall-photos').upload(path, new Blob(['x'], { type: 'image/jpeg' }), { contentType: 'image/jpeg' }));
  await page.route('**/storage/v1/object/stall-photos', (route) => route.fulfill({ status: 500, json: { message: 'down' } }));
  await page.goto('/settings');
  await remove(page).click();
  await forever(page).click();
  await expect(page.locator('.toast')).toHaveText('מחיקת התמונות לא הושלמה, אז החשבון עוד קיים. נסו שוב.');
  await expect(dialog(page)).toBeVisible();
  expect(await exists(producer)).toBe(true);

  await page.unroute('**/storage/v1/object/stall-photos');
  await makeFair(producer, 'יריד מכרטיסייה אחרת');
  await forever(page).click();
  await expect(page.locator('.toast')).toContainText('קודם צריך לבטל');
  await expect(dialog(page)).toHaveCount(0);
  expect(await exists(producer)).toBe(true);
  expect(await must(admin.storage.from('stall-photos').list(producer.userId))).toHaveLength(1); // nothing was deleted on the way
});
