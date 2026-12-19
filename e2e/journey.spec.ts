/** One fair from start to finish, with a real producer and a real stall, each in their own window. */
import { expect, test } from '@playwright/test';
import { becomeProducer, becomeStall, chooseSizes, cleanUp, daysAhead, person, type Person } from './helpers';

test.describe.configure({ mode: 'serial' });
const SHOTS = process.env.SHOTS;
const shot = async (p: Person, name: string) => {
  if (SHOTS) await p.page.screenshot({ path: `${SHOTS}/${name}.png`, animations: 'disabled' });
};
let producer: Person, stall: Person, fairId: string;
const fairName = `יריד הבדיקה ${crypto.randomUUID().slice(0, 6)}`;
const stallName = `קרמיקה ים ${crypto.randomUUID().slice(0, 6)}`;

test.afterAll(cleanUp);

test('a producer signs up with the required fields only @main', async ({ browser }) => {
  producer = await person(browser);
  await shot(producer, '01-role');
  await producer.page.getByRole('button', { name: 'אני מפיק/ה ירידים' }).click();
  await producer.page.getByRole('button', { name: 'יאללה, מתחילים' }).click();
  await expect(producer.page.getByRole('status').filter({ hasText: 'חסר שם ההפקה' })).toBeVisible();
  await shot(producer, '02-producer-form');
  await producer.page.getByRole('button', { name: 'שינוי תפקיד' }).click();
  await becomeProducer(producer, 'הפקות בדיקה');
  await shot(producer, '03-producer-home');
});

test('builds and publishes a fair in four steps @main', async () => {
  const { page } = producer;
  await page.goto('/my');
  await page.getByRole('link', { name: 'יריד חדש' }).click();
  await page.getByLabel('שם היריד').fill(fairName);
  await page.getByLabel('תאריך', { exact: true }).fill(daysAhead(20));
  await page.getByLabel('עיר', { exact: true }).fill('חיפה');
  await page.getByLabel('כמה מבקרים צפויים?').fill('2.5');
  await page.getByRole('button', { name: 'המשך' }).click();
  await expect(page.locator('.toast')).toHaveText('מספר המבקרים הוא מספר שלם, עד מיליון.');
  await expect(page.getByLabel('כמה מבקרים צפויים?')).toBeFocused();
  await page.getByLabel('כמה מבקרים צפויים?').fill('2000');
  await expect(page.locator('[data-note]')).toHaveText('נשמר כטיוטה');
  await expect(page).toHaveURL(/\/fair\/\d+\/edit\/details/);
  fairId = /fair\/(\d+)/.exec(page.url())![1]!;
  await shot(producer, '04-wizard-details');
  await page.getByRole('button', { name: 'המשך' }).click();

  // page: text, two sizes, what the producer provides, a hidden link
  await page.getByRole('button', { name: /^טקסט/ }).first().click();
  await page.getByRole('textbox', { name: 'טקסט' }).fill('יריד יוצרים בחצר מקורה.');
  await page.getByRole('button', { name: /^גודלי דוכנים/ }).click();
  await page.getByRole('button', { name: 'בחירת גדלים' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'שמירה' }).click();
  await expect(page.locator('.toast')).toHaveText('צריך לסמן גודל אחד לפחות.');
  await page.getByRole('dialog').getByRole('checkbox', { name: 'S', exact: true }).check();
  await page.getByRole('dialog').getByRole('button', { name: 'שמירה' }).click();
  await expect(page.locator('.toast')).toHaveText('חסר מחיר לגודל S.');
  await expect(page.getByLabel('מחיר S')).toBeFocused();
  await page.getByLabel('מחיר S').fill('400');
  await page.getByRole('dialog').getByRole('button', { name: 'שמירה' }).click();
  await chooseSizes(page, { M: '600' }); // a second one, later
  await expect(page.locator('[data-t=price]')).toHaveCount(2);
  await page.getByLabel('רוחב M').fill('2');
  await page.getByLabel('עומק M').fill('2.5');

  // a picture of ours instead of a photo
  await page.getByRole('button', { name: /^תמונה/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'נמל', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'שמירה' }).click();
  await expect(page.getByRole('button', { name: /^תמונה/ })).toContainText('נמל');
  await shot(producer, '05-wizard-page');
  await page.getByRole('button', { name: 'מה ההפקה מספקת', exact: true }).click();
  await page.locator('[data-provided="חשמל"]').check();
  await page.getByLabel('הערה על חשמל').fill('שקע לכל דוכן');
  await page.getByRole('button', { name: 'מי משתתף', exact: true }).click();
  await page.getByRole('button', { name: 'מפה', exact: true }).click();
  // the last block moves up with the keyboard
  await page.locator('[data-item="4"] [data-grip]').press('ArrowUp');
  await expect(page.locator('[data-item="3"]')).toContainText('מפה');
  await page.getByRole('button', { name: 'איך זה ייראה' }).click();
  await expect(page.getByText('כך דוכנים יראו את העמוד')).toBeVisible();
  await expect(page.getByText('שקע לכל דוכן')).toBeVisible();
  await shot(producer, '06-preview');
  await page.getByRole('link', { name: 'חזרה לעריכה' }).click();
  await page.getByRole('button', { name: 'המשך' }).click();

  // questions: a ready one, and one of my own for fashion stalls only
  await expect(page.getByRole('heading', { name: 'מה חשוב לך לדעת על הדוכן?' })).toBeVisible();
  await page.getByRole('button', { name: 'צריכים חשמל?' }).click();
  await page.locator('[data-item="0"]').getByRole('button', { name: 'צריכים חשמל?' }).click();
  await page.getByLabel('חובה לענות').check();
  await page.getByRole('button', { name: 'סיום' }).click();
  await page.getByRole('button', { name: 'שאלה משלי' }).click();
  await page.getByLabel('השאלה', { exact: true }).fill('כמה מתלים אתם מביאים?');
  await page.getByLabel('רק קטגוריות מסוימות').check();
  await page.getByRole('button', { name: 'הוספה', exact: true }).first().click();
  await page.getByRole('dialog').getByText('ביגוד והנעלה', { exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'שמירה' }).click();
  await expect(page.locator('[data-audience]')).toContainText('ביגוד והנעלה');
  await shot(producer, '07-wizard-questions');
  await page.getByRole('button', { name: 'המשך' }).click();

  // publish
  await page.getByText('ביט או PayBox לפי מספר טלפון').click();
  await page.getByLabel('דרך אחרת').fill('מזומן ביום היריד');
  await shot(producer, '08-wizard-publish');
  await page.getByRole('button', { name: 'פרסום היריד' }).click();
  await expect(page.locator('.toast')).toHaveText('היריד פורסם');
  await expect(page).toHaveURL(`/manage/${fairId}`);
});

test('a stall that opens a shared link signs up and lands on that fair @main', async ({ browser }) => {
  stall = await person(browser, `/fair/${fairId}`);
  await expect(stall.page.getByRole('heading', { name: 'מה מביא אותך לכאן?' })).toBeVisible();
  await becomeStall(stall, stallName);
  await expect(stall.page.getByRole('heading', { name: fairName })).toBeVisible();
  await expect(stall.page).toHaveURL(`/fair/${fairId}`);
  await shot(stall, '10-fair');
});

test('the stall finds the fair in its feed and asks to join @main', async () => {
  const { page } = stall;
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' })).toBeVisible();
  await shot(stall, '11-stall-home');
  await page.getByPlaceholder('שם יריד או עיר').fill(fairName);
  await expect(page.getByRole('link', { name: new RegExp(fairName) })).toContainText('2,000מבקרים');
  await page.getByRole('link', { name: new RegExp(fairName) }).click();
  await page.getByRole('button', { name: 'בקשה להצטרף' }).click();
  const sheet = page.getByRole('dialog');
  await expect(sheet.getByText('צריכים חשמל?')).toBeVisible();
  await expect(sheet.getByText('כמה מתלים אתם מביאים?')).toHaveCount(0); // asked of fashion stalls only
  await sheet.getByRole('button', { name: 'שליחת הבקשה' }).click();
  await expect(page.getByText('צריך לבחור גודל דוכן.')).toBeVisible();
  await sheet.getByText('M', { exact: true }).click();
  await sheet.getByRole('button', { name: 'שליחת הבקשה' }).click();
  await expect(page.getByText('חסרה תשובה')).toBeVisible();
  await sheet.getByText('כן', { exact: true }).click();
  await sheet.getByLabel(/הודעה למפיק/).fill('נשמח להצטרף!');
  await shot(stall, '12-apply');
  await sheet.getByRole('button', { name: 'שליחת הבקשה' }).click();
  await expect(page).toHaveURL('/my');
  await expect(page.getByText('הבקשה נשלחה').first()).toBeVisible();
  await shot(stall, '13-stall-my');
});

test('the producer sees it, talks and approves; phones stay hidden until then @main', async () => {
  const { page } = producer;
  await page.goto('/my');
  await page.getByRole('button', { name: '1 מחכה לך' }).click();
  await expect(page.getByText('מחכים לתשובה שלך')).toBeVisible();
  await shot(producer, '14-producer-home');
  await page.getByRole('link', { name: new RegExp(stallName) }).first().click();
  await expect(page.locator('.pair').filter({ hasText: 'צריכים חשמל?' })).toContainText('כן');
  await expect(page.getByRole('link', { name: 'וואטסאפ' })).toHaveCount(0);
  await shot(producer, '15-request');
  await page.getByRole('link', { name: "צ'אט" }).click();
  await expect(page.getByText('נשמח להצטרף!')).toBeVisible();

  // the stall has the conversation open and gets the answer live
  await stall.page.goto('/chats');
  await stall.page.getByRole('link', { name: new RegExp(fairName) }).click();
  await stall.page.waitForTimeout(1500); // the live connection
  await page.getByLabel('הודעה', { exact: true }).fill('מעולה, מאשרת עכשיו');
  await page.getByRole('button', { name: 'שליחה' }).click();
  await expect(stall.page.getByText('מעולה, מאשרת עכשיו')).toBeVisible();

  await page.goto(`/manage/${fairId}`);
  await page.getByRole('button', { name: 'אישור', exact: true }).click();
  await expect(page.getByText('טרם שולם')).toBeVisible();
  await expect(stall.page.getByText('אושרת ליריד')).toBeVisible();
  await shot(stall, '16-chat');
  await page.getByRole('link', { name: new RegExp(stallName) }).click();
  await expect(page.getByRole('link', { name: 'וואטסאפ' })).toBeVisible();
});

test('payment: the stall reports, the producer confirms @main', async () => {
  const s = stall.page;
  await s.goto('/my');
  await expect(s.getByRole('heading', { name: 'מחכה לך' })).toBeVisible();
  await s.getByRole('button', { name: /לתשלום/ }).click();
  await expect(s.getByText('052-2222222')).toBeVisible();
  await expect(s.getByText('מזומן ביום היריד')).toBeVisible();
  await shot(stall, '17-pay');
  await s.getByRole('button', { name: 'שילמתי' }).click();
  await expect(s.getByText('דיווחת ששילמת')).toBeVisible();

  const p = producer.page;
  await p.goto(`/manage/${fairId}`);
  await p.getByRole('button', { name: 'אישור תשלום' }).click();
  await expect(p.getByRole('button', { name: '1 שילמו' })).toBeVisible();
  await shot(producer, '18-manage');
  await s.goto('/my');
  await expect(s.getByText('אושר ושולם')).toBeVisible();
});

test('map: places the stall and a manual one; the stall sees only its own spot @main', async () => {
  const p = producer.page;
  await p.goto(`/manage/${fairId}/map`);
  await p.getByRole('link', { name: 'בניית מפה' }).click();
  const addM = p.getByRole('button', { name: 'דוכן M' });
  await addM.click();
  await addM.click();
  await p.getByRole('button', { name: 'אזור עם שם' }).click();
  const spot = p.getByRole('button', { name: 'מקום 2' });
  await spot.scrollIntoViewIfNeeded();
  const before = (await spot.boundingBox())!;
  await p.mouse.move(before.x + 8, before.y + 8);
  await p.mouse.down();
  await p.mouse.move(before.x + 8, before.y + 108, { steps: 5 });
  await p.mouse.up();
  expect((await spot.boundingBox())!.y).toBeGreaterThan(before.y + 60);
  await shot(producer, '19-map-edit');
  await p.getByRole('button', { name: 'שמירה' }).click();
  await expect(p.getByText('עוד אין להם מקום')).toBeVisible();

  await p.getByRole('button', { name: /מקום 1/ }).click();
  await p.getByRole('dialog').getByRole('button', { name: new RegExp(stallName) }).click();
  await expect(p.getByRole('button', { name: 'מקום 1 תפוס' })).toBeVisible();
  await p.getByRole('button', { name: /מקום 2/ }).click();
  await p.getByRole('dialog', { name: 'מקום 2' }).getByRole('button', { name: 'דוכן שלא מהאפליקציה' }).click();
  await p.getByLabel('שם הדוכן').fill('בירה מהמושב');
  await p.getByLabel('קטגוריה').selectOption('אוכל');
  await shot(producer, '20-manual');
  await p.getByRole('button', { name: 'הוספה למפה' }).click();
  await expect(p.getByRole('button', { name: 'מקום 2 תפוס' })).toBeVisible();
  await shot(producer, '21-map');

  await p.getByRole('link', { name: 'דוכנים', exact: true }).click();
  await p.getByRole('button', { name: 'עוד', exact: true }).click();
  await p.getByRole('button', { name: /ידניים/ }).click();
  await expect(p.getByText('בירה מהמושב')).toBeVisible();
  await expect(p.getByText(stallName)).toHaveCount(0);

  const s = stall.page;
  await s.goto('/my');
  await s.getByRole('link', { name: /מקום 1/ }).click();
  await expect(s.getByText('אתם כאן')).toBeVisible();
  await shot(stall, '22-my-spot');
  await s.goto(`/fair/${fairId}`);
  await expect(s.getByRole('heading', { name: 'מפת היריד' })).toBeVisible();
  await expect(s.getByText('בירה מהמושב')).toHaveCount(0);
  await expect(s.getByRole('listitem').filter({ hasText: stallName })).toBeVisible(); // "מי משתתף"
});

test('a new time reaches the approved stall @main', async () => {
  const p = producer.page;
  await p.goto(`/manage/${fairId}/page`);
  await shot(producer, '23-manage-page');
  await p.getByRole('link', { name: /^פרטים/ }).click();
  await p.getByLabel('משעה').fill('09:00');
  await p.getByRole('button', { name: 'שמירת השינויים' }).click();
  await expect(p).toHaveURL(`/manage/${fairId}/page`);
  await stall.page.goto('/my');
  await expect(stall.page.getByText(/השעות השתנו/)).toBeVisible();
  await shot(stall, '24-changed');
});

test('cancelling needs a reason, frees the spot and allows asking again @main', async () => {
  const s = stall.page;
  await s.getByRole('button', { name: 'ביטול השתתפות' }).click();
  await s.getByRole('button', { name: 'ביטול ההשתתפות' }).click();
  await expect(s.getByText('צריך לכתוב כמה מילים')).toBeVisible();
  await s.getByLabel('סיבה').fill('לא מסתדר לי התאריך');
  await s.getByRole('button', { name: 'ביטול ההשתתפות' }).click();
  await s.getByRole('link', { name: /היסטוריה/ }).click();
  await expect(s.getByText('לא מסתדר לי התאריך')).toBeVisible();
  await producer.page.goto(`/manage/${fairId}/map`);
  await expect(producer.page.getByRole('button', { name: 'מקום 1 פנוי' })).toBeVisible();
  await s.getByRole('link', { name: 'להגיש שוב' }).click();
  await s.getByRole('button', { name: 'בקשה להצטרף' }).click();
  // the answer from last time is already there
  await expect(s.getByRole('dialog').getByRole('radio', { name: 'כן' })).toBeChecked();
});

test('nothing failed quietly @main', () => {
  expect(producer.errors).toEqual([]);
  expect(stall.errors).toEqual([]);
});
