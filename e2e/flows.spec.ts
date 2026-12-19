/** Everything around the main journey: invitations, both roles, external fairs, closing and cancelling, the profile. */
import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { becomeProducer, becomeStall, chooseSizes, cleanUp, daysAhead, fillStall, makeFair, person, PRODUCER_HOME } from './helpers';

test.afterEach(cleanUp);
const stamp = () => crypto.randomUUID().slice(0, 6);

test('an invited stall answers the questions and is approved at once, or says no', async ({ browser }) => {
  const [producer, yes, no] = await Promise.all([person(browser), person(browser), person(browser)]);
  const [name, other] = [`דוכן כן ${stamp()}`, `דוכן לא ${stamp()}`];
  await Promise.all([becomeProducer(producer, 'הפקות הזמנה'), becomeStall(yes, name), becomeStall(no, other)]);
  const title = `יריד הזמנות ${stamp()}`;
  const fair = await makeFair(producer, title);
  const p = producer.page;
  for (const stall of [name, other]) {
    await p.goto('/');
    await p.getByPlaceholder('שם דוכן או מוצר').fill(stall);
    await p.getByRole('button', { name: 'הזמנה ליריד' }).click();
    await p.getByLabel(/כמה מילים/).fill('נשמח שתבואו');
    await p.getByRole('button', { name: 'שליחת ההזמנה' }).click();
    await expect(p.getByText('הזמנה נשלחה').first()).toBeVisible();
  }

  await yes.page.goto('/my');
  await expect(yes.page.getByText('הוזמנת')).toBeVisible();
  await yes.page.getByRole('link', { name: 'לפרטים' }).click();
  await yes.page.getByRole('button', { name: /הוזמנת/ }).click();
  await yes.page.getByRole('dialog').getByText('S', { exact: true }).click();
  await yes.page.getByRole('button', { name: 'אישור והצטרפות' }).click();
  await expect(yes.page.getByText('אושרת, עוד לא שילמת')).toBeVisible();

  await no.page.goto('/my');
  await no.page.getByRole('button', { name: 'לא מתאים לי' }).click();
  await no.page.getByRole('dialog').getByRole('button', { name: 'לא מתאים לי' }).click();
  await expect(no.page.getByRole('link', { name: 'היסטוריה (1)' })).toBeVisible();

  await p.goto(`/manage/${fair}`);
  await expect(p.getByText('לא התאים לדוכן')).toBeVisible();
  await p.getByRole('button', { name: '1 אושרו' }).click();
  await expect(p.getByText(other)).toHaveCount(0);
  await p.getByRole('button', { name: 'סימון כשולם' }).click(); // cash, without a report
  await expect(p.getByRole('button', { name: '1 שילמו' })).toBeVisible();
  for (const x of [producer, yes, no]) expect(x.errors).toEqual([]);
});

test('one person with both roles switches sides, and fills the second profile on the way', async ({ browser }) => {
  const me = await person(browser);
  const { page } = me;
  await page.getByRole('button', { name: 'גם וגם' }).click();
  await page.getByRole('button', { name: 'מהדוכן שלי' }).click();
  await fillStall(page, 'שני הצדדים', 'תכשיטים', ['השרון'], '0501234567');
  await expect(page.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' })).toBeVisible();
  await page.getByRole('button', { name: 'מפיק', exact: true }).click();
  await page.getByLabel('שם ההפקה').fill('ההפקה שלי');
  await page.getByLabel('וואטסאפ').fill('0501234567');
  await page.getByRole('button', { name: 'יאללה, מתחילים' }).click();
  await expect(page.getByRole('heading', { name: PRODUCER_HOME })).toBeVisible();

  const fair = await makeFair(me, 'היריד שלי');
  await page.getByPlaceholder('שם דוכן או מוצר').fill('שני הצדדים');
  await expect(page.getByText('הדוכן שלך').first()).toBeVisible(); // cannot invite yourself
  await page.goto(`/fair/${fair}`);
  await expect(page.getByText('היריד שלך')).toBeVisible();

  // only a producer: the switch disappears
  await page.goto('/settings');
  await page.getByLabel(/^מפיק/).check();
  await expect(page.getByText('התפקיד עודכן')).toBeVisible(); // a new address would cut the save off
  await page.goto('/');
  await expect(page.getByRole('heading', { name: PRODUCER_HOME })).toBeVisible();
  await expect(page.getByRole('group', { name: 'באיזה צד אני' })).toHaveCount(0);
  expect(me.errors).toEqual([]);
});

test('a fair that is only a link', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות קישור'), becomeStall(stall, 'דוכן קישור')]);
  const { page } = producer;
  const title = `יריד בקישור ${stamp()}`;
  await page.goto('/fair/new');
  await page.getByLabel('שם היריד').fill(title);
  await page.getByLabel('תאריך', { exact: true }).fill('2030-01-11');
  await page.getByLabel('עיר', { exact: true }).fill('עיר שלא קיימת');
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page.getByText('חסר: עיר ואזור')).toBeVisible();
  await page.getByLabel(/^אזור/).selectOption('השרון');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'להשתמש רק בקישור' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page.getByText('חסר: קישור תקין להרשמה')).toBeVisible();
  await page.getByLabel('קישור להרשמה').fill('example.com/form');
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'פרסום היריד' }).click();
  await expect(page.getByText('הבקשות ליריד הזה מגיעות לקישור שלך, לא לכאן.')).toBeVisible();
  const path = new URL(page.url()).pathname.replace('/manage', '/fair');
  await stall.page.goto(path);
  await expect(stall.page.getByRole('link', { name: 'בקשה להצטרף' })).toHaveAttribute('href', 'https://example.com/form');
  for (const x of [producer, stall]) expect(x.errors).toEqual([]);
});

test('closing, reopening, selling out and cancelling', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, 'הפקות מצבים'), becomeStall(stall, 'דוכן מצבים')]);
  const fair = await makeFair(producer, `יריד מצבים ${stamp()}`);
  const [p, s] = [producer.page, stall.page];
  await p.goto(`/manage/${fair}/page`);
  await p.getByRole('button', { name: 'סגירת הרשמה' }).click();
  await expect(p.getByRole('heading', { name: 'ההרשמה סגורה' })).toBeVisible();
  await s.goto(`/fair/${fair}`);
  await expect(s.getByRole('button', { name: 'ההרשמה סגורה' })).toBeDisabled();
  await p.getByRole('button', { name: 'פתיחת ההרשמה מחדש' }).click();
  await expect(p.getByRole('heading', { name: 'ההרשמה פתוחה' })).toBeVisible();

  // both sizes are marked as sold out
  await p.getByRole('link', { name: /^עמוד היריד/ }).click();
  await p.getByRole('button', { name: /^גודלי דוכנים/ }).click();
  for (const i of [0, 1]) await p.locator('[data-t=soldOut]').nth(i).check();
  await p.getByRole('button', { name: 'שמירת השינויים' }).click();
  await expect(p).toHaveURL(`/manage/${fair}/page`);
  await s.reload();
  await expect(s.getByRole('button', { name: 'כל הדוכנים אזלו' })).toBeDisabled();

  await p.getByRole('button', { name: 'ביטול היריד' }).click();
  await p.getByRole('dialog').getByRole('button', { name: 'ביטול היריד' }).click();
  await expect(p.locator('.notice')).toHaveText('היריד בוטל');
  await s.reload();
  await expect(s.getByRole('button', { name: 'היריד בוטל' })).toBeDisabled();
  for (const x of [producer, stall]) expect(x.errors).toEqual([]);
});

test('the full profile with a picture, a draft that comes back, and signing out', async ({ browser }) => {
  const stall = await person(browser);
  await becomeStall(stall, 'דוכן פרופיל');
  const { page } = stall;
  await page.getByRole('link', { name: 'פרופיל', exact: true }).click();
  await page.getByRole('link', { name: 'עריכת פרופיל' }).click();
  await page.getByRole('button', { name: 'הוספה' }).click(); // up to 6 categories, and one in the stall's own words
  const choice = page.getByRole('dialog');
  for (const c of ['קרמיקה וכלי אוכל', 'אמנות והדפסים', 'עבודות יד', 'נרות וריחות', "וינטג' ויד שנייה"]) await choice.getByText(c, { exact: true }).click();
  await expect(choice.getByRole('checkbox', { name: 'חיות מחמד' })).toBeDisabled();
  await choice.getByRole('checkbox', { name: 'אחר' }).check();
  await choice.getByLabel('קטגוריה אחרת').fill('צעצועים');
  await choice.getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByRole('button', { name: 'שינוי', exact: true })).toBeVisible();
  await page.getByLabel('תיאור').fill('עבודת יד מכסף');
  await page.getByLabel('אינסטגרם').fill('https://www.instagram.com/my.stall/');
  await page.getByLabel('ממחיר').fill('40');
  await page.getByLabel('עד מחיר').fill('250');
  await page.getByLabel('רוחב במטרים').fill('2');
  await page.getByLabel('עומק במטרים').fill('1');
  await page.locator('[data-photos] input[type=file]').setInputFiles(['public/photos/v1-1.jpg', 'public/photos/v1-2.jpg']);
  await expect(page.locator('[data-photos] img')).toHaveCount(2);
  await page.getByRole('button', { name: 'שמירת השינויים' }).click();
  await expect(page.getByRole('heading', { name: 'דוכן פרופיל' })).toBeVisible();
  await expect(page.getByText("תכשיטים, קרמיקה וכלי אוכל, אמנות והדפסים, עבודות יד, נרות וריחות, וינטג' ויד שנייה, צעצועים")).toBeVisible();
  await expect(page.getByRole('link', { name: '@my.stall' })).toHaveAttribute('href', 'https://www.instagram.com/my.stall/');
  await page.getByRole('button', { name: 'תמונה 1', exact: true }).click();
  await expect(page.getByRole('dialog').getByText('1 / 2')).toBeVisible();
  await page.keyboard.press('ArrowLeft');
  await expect(page.getByRole('dialog').getByText('2 / 2')).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('link', { name: 'הגדרות' }).click();
  await page.getByRole('button', { name: 'יציאה מהחשבון' }).click();
  await expect(page.getByRole('button', { name: 'התחברות עם גוגל' })).toBeVisible();
  await page.goto('/my');
  await expect(page.getByRole('button', { name: 'התחברות עם גוגל' })).toBeVisible();
  expect(stall.errors).toEqual([]);
});

test('a draft is kept, continued and deleted', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות טיוטה');
  const { page } = producer;
  await page.goto('/my');
  await page.getByRole('link', { name: 'יריד חדש' }).click();
  await page.getByLabel('שם היריד').fill('טיוטה שלי');
  await page.getByRole('link', { name: 'יציאה' }).click(); // before the automatic save
  await page.getByRole('link', { name: 'הירידים שלי' }).click();
  await page.getByRole('link', { name: /טיוטה שלי/ }).click();
  await expect(page.getByLabel('שם היריד')).toHaveValue('טיוטה שלי');
  const id = /fair\/(\d+)/.exec(page.url())![1];
  await page.goto(`/fair/${id}/edit/publish`);
  await expect(page.getByText('עוד חסר לפני פרסום')).toBeVisible();
  await page.getByRole('button', { name: 'פרסום היריד' }).click();
  await expect(page.locator('.toast')).toContainText('עוד חסר');
  await page.getByRole('button', { name: 'מחיקת הטיוטה' }).click();
  await page.getByRole('button', { name: 'מחיקה', exact: true }).click();
  await expect(page.getByText('עוד אין לך ירידים')).toBeVisible();
  expect(producer.errors).toEqual([]);
});

test('a fair cannot end before it starts, and Bit needs a mobile number', async ({ browser }) => {
  const { page, errors } = await person(browser).then(async (p) => (await becomeProducer(p, 'הפקות שעות'), p));
  await page.goto('/my');
  await page.getByRole('link', { name: 'יריד חדש' }).click();
  await page.getByLabel('שם היריד').fill('יריד ערב');
  await page.getByLabel('תאריך', { exact: true }).fill(daysAhead(20));
  await page.getByLabel('עיר', { exact: true }).fill('חיפה');
  await page.getByLabel('משעה').fill('17:00'); // the end is still 16:00, which is what a new fair starts with
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page.getByText('חסר: שעת סיום שאחרי ההתחלה.')).toBeVisible();
  await expect(page.getByLabel('עד שעה')).toBeFocused();
  await page.getByLabel('עד שעה').fill('01:00'); // into the night is fine
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page).toHaveURL(/\/edit\/page$/);

  await chooseSizes(page, { S: '300' });
  await page.getByRole('button', { name: 'המשך' }).click();
  await page.getByRole('button', { name: 'המשך לפרסום' }).click();
  await page.getByText('ביט או PayBox לפי מספר טלפון').click();
  await page.getByLabel('מספר טלפון לתשלום').fill('03-5555555');
  await page.getByRole('button', { name: 'פרסום היריד' }).click();
  await expect(page.getByText('חסר: מספר נייד לתשלום.')).toBeVisible();
  await page.getByLabel('מספר טלפון לתשלום').fill('050-5555555');
  await page.getByRole('button', { name: 'פרסום היריד' }).click();
  await expect(page.locator('.toast')).toHaveText('היריד פורסם');
  expect(errors).toEqual([]);
});

test('an address without https moves to the secure one, and keeps the place', async ({ page }) => {
  for (const [file, path] of [['index.html', '/fair/7?x=1#end'], ['public/privacy.html', '/privacy']] as const) {
    const html = readFileSync(file, 'utf8').replace(/<script type="module".*<\/script>/, '');
    await page.route(/^https?:\/\/fairlink\.example\//, (r) => r.fulfill({ contentType: 'text/html', body: r.request().url().startsWith('http:') ? html : '<h1>secure</h1>' }));
    await page.goto(`http://fairlink.example${path}`).catch(() => {}); // cut off by the move itself
    await expect(page).toHaveURL(`https://fairlink.example${path}`);
    await page.unrouteAll();
  }
});
