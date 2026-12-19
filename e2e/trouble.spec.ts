/** When things go wrong: no connection, slow pictures, two people at once, the Back button, half-filled forms. */
import { expect, test, type Page, type Route } from '@playwright/test';
import { admin, becomeProducer, becomeStall, chooseSizes, cleanUp, daysAhead, fillStall, makeFair, person, type Person } from './helpers';

test.describe.configure({ mode: 'parallel' });
test.afterEach(cleanUp);

const API = '**/rest/v1/';
/** Other tests run at the same time and see the same lists, so a fair that is searched for needs its own name. */
const unique = (title: string) => `${title} ${crypto.randomUUID().slice(0, 6)}`;
const fail = (route: Route) => route.fulfill({ status: 500, json: { message: 'down', code: 'XX000' } });
const slow = (ms: number) => async (route: Route) => {
  await new Promise((r) => setTimeout(r, ms));
  await route.continue().catch(() => {});
};
const must = async <T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> => {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
};
const dialog = (page: Page) => page.locator('[role=dialog]:not([data-leaving] *):not([data-leaving])');
const button = (root: Page | ReturnType<typeof dialog>, name: string | RegExp) => root.getByRole('button', { name, exact: typeof name === 'string' });

/** A 40x40 picture drawn in the browser, half of it see-through. */
async function picture(page: Page): Promise<{ name: string; mimeType: string; buffer: Buffer }> {
  const url = await page.evaluate(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 40;
    const x = c.getContext('2d')!;
    x.fillStyle = 'red';
    x.fillRect(0, 0, 20, 40);
    return c.toDataURL('image/png');
  });
  return { name: 'p.png', mimeType: 'image/png', buffer: Buffer.from(url.split(',')[1]!, 'base64') };
}

async function pair(browser: Parameters<typeof person>[0], name: string) {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await Promise.all([becomeProducer(producer, `הפקות ${name}`), becomeStall(stall, `דוכן ${name}`)]);
  await stall.page.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' }).waitFor();
  return { producer, stall, p: producer.page, s: stall.page };
}
async function ask(stall: Person, fair: number): Promise<number> {
  const [type] = await must(stall.db.from('stall_types').select('id').eq('fair_id', fair).order('position'));
  return (await must(stall.db.rpc('request_join', { p_fair: fair, p_type: type!.id }))).id;
}
const participation = async (id: number) => (await admin.from('participations').select().eq('id', id).single()).data!;

/* ---------- loading ---------- */
test('a screen that cannot load says so, and "try again" works', async ({ browser }) => {
  const { s } = await pair(browser, 'טעינה');
  const home = s.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' });
  // this phone was here before: the screen opens from what it stored, and a message says that the server did not answer
  await s.waitForLoadState('networkidle');
  await s.route(API + 'fairs?*', fail);
  await s.goto('/');
  await expect(home).toBeVisible();
  await expect(s.locator('.toast')).toBeVisible({ timeout: 15_000 });
  await expect(s.getByText('לא הצלחנו לטעון את המסך.')).toHaveCount(0);
  await s.unroute(API + 'fairs?*');

  // and with nothing stored
  await s.addInitScript(() => localStorage.removeItem('fairlink-kept'));
  for (const what of ['fairs?*', 'profiles?*', 'rpc/touch_visit']) {
    await s.route(API + what, fail);
    await s.goto('/');
    await expect(s.getByText('לא הצלחנו לטעון את המסך.')).toBeVisible({ timeout: 15_000 });
    await expect(s.getByText('התחברות עם גוגל')).toHaveCount(0); // still signed in
    await s.unroute(API + what);
    await button(s, 'ניסיון נוסף').click();
    await expect(s.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' })).toBeVisible();
  }
  await s.route(API + 'fairs?*', slow(1200));
  await s.goto('/');
  await expect(s.getByRole('status', { name: 'טוען' })).toBeVisible();
  await expect(s.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' })).toBeVisible();
});

test('a sign-in that is no longer good leads to the sign-in screen', async ({ browser }) => {
  const [gone, spoiled] = [await person(browser), await person(browser)];
  for (const x of [gone, spoiled]) await becomeStall(x, 'דוכן שנעלם');
  await admin.auth.admin.deleteUser(gone.userId);
  await spoiled.page.evaluate(() => {
    const name = Object.keys(localStorage).find((k) => k.endsWith('-auth-token'))!;
    const kept = JSON.parse(localStorage.getItem(name)!);
    localStorage.setItem(name, JSON.stringify({ ...kept, access_token: `${kept.access_token.slice(0, -8)}AAAAAAAA` }));
  });
  for (const { page } of [gone, spoiled]) {
    await page.goto('/my');
    await expect(page.getByRole('button', { name: 'התחברות עם גוגל' })).toBeVisible();
    await page.reload();
    await expect(page.getByRole('button', { name: 'התחברות עם גוגל' })).toBeVisible();
  }
});

test('addresses that make no sense lead home', async ({ browser }) => {
  const { s, p } = await pair(browser, 'כתובות');
  for (const path of ['/fair/abc', '/fair/5.5', '/fair/-1', '/fair/1e3', '/chat/abc', '/stall/abc', '/nothing/here', '/fair/999999999']) {
    await s.goto(path);
    await expect(s.getByRole('heading', { level: 1 })).toHaveText(/ירידים\s*שמחפשים\s*דוכנים|הודעות/);
  }
  for (const path of ['/manage/abc', '/request/abc', '/fair/abc/edit/details']) {
    await p.goto(path);
    await expect(p.getByRole('heading', { level: 1 })).toHaveText(/דוכנים\s*ליריד\s*שלך/);
  }
});

/* ---------- signing up ---------- */
test('signing up survives a failed save, and the news arrives without a reload', async ({ browser }) => {
  const [producer, stall] = await Promise.all([person(browser), person(browser)]);
  await becomeProducer(producer, 'הפקות הרשמה');
  const { page } = stall;
  await page.route(API + 'stall_private*', fail);
  await button(page, 'יש לי דוכן').click();
  await fillStall(page, 'דוכן הרשמה', 'תכשיטים', ['חיפה והצפון'], '050-1111111');
  await expect(page.getByText('משהו השתבש')).toBeVisible();
  await page.reload(); // even now the phone is still asked for
  await expect(page.getByRole('heading', { name: 'כמה פרטים על הדוכן' })).toBeVisible();
  await expect(page.getByLabel('שם העסק')).toHaveValue('דוכן הרשמה');
  await page.getByLabel('וואטסאפ').fill('050-1111111');
  await button(page, 'יאללה, מתחילים').click();
  await expect(page.getByText('משהו השתבש')).toBeVisible();
  await page.unroute(API + 'stall_private*');
  await button(page, 'יאללה, מתחילים').click();
  await expect(page.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' })).toBeVisible();
  const me = await must(stall.db.from('stalls').select('id, stall_private(whatsapp)').eq('owner_id', stall.userId).single());
  expect(JSON.stringify(me)).toContain('050-1111111');

  const fair = await makeFair(producer, 'יריד הרשמה');
  await must(producer.db.rpc('invite_stall', { p_fair: fair, p_stall: (me as { id: number }).id, p_note: 'בואו' }));
  await expect(page.locator('[data-unread]')).toHaveText('2');
  await page.getByRole('link', { name: 'הודעות' }).click();
  await expect(page.getByText('הפקות הרשמה')).toBeVisible();
});

test('a spot on the map reaches the stall without a reload, and so does a move', async ({ browser }) => {
  const { producer, stall, s } = await pair(browser, 'שיבוץ');
  const fair = await makeFair(producer, 'יריד שיבוץ');
  const id = await ask(stall, fair);
  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  const spot = (n: number) => ({ id: `s${n}`, label: String(n), type: null, x: n * 4, y: 2, w: 2, h: 2 });
  await must(producer.db.rpc('save_map', { p_fair: fair, p_layout: { w: 20, h: 24, areas: [], spots: [spot(1), spot(2)] } }).then((r) => ({ ...r, data: true })));
  const put = (n: number) => must(producer.db.rpc('assign_spot', { p_fair: fair, p_spot: `s${n}`, p_id: id }).then((r) => ({ ...r, data: true })));
  const opened = s.waitForEvent('websocket', (ws) => ws.url().includes('realtime')).then((ws) => ws.waitForEvent('framereceived', (f) => String(f.payload).includes('postgres_changes') && String(f.payload).includes('"ok"')));
  await s.goto('/my');
  await expect(s.getByText('אושרת, עוד לא שילמת')).toBeVisible();
  await opened;
  await put(1);
  await s.getByRole('link', { name: 'מקום 1 במפה' }).click();
  await expect(s.locator('.spot-number')).toHaveText('1');
  await put(2);
  await expect(s.locator('.spot-number')).toHaveText('2');
  await must(producer.db.from('map_assignments').delete().eq('fair_id', fair).eq('spot_id', 's2').select('spot_id'));
  await expect(s.getByText('עוד לא נקבע לך מקום ביריד.')).toBeVisible();
});

test('whoever was slower is told what happened meanwhile', async ({ browser }) => {
  const { producer, stall, s } = await pair(browser, 'איטי');
  const fair = await makeFair(producer, 'יריד איטי');
  const id = await ask(stall, fair);
  await s.goto('/my');
  await button(s, 'ביטול בקשה').click();
  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  await button(dialog(s), 'ביטול הבקשה').click();
  await expect(s.locator('.toast')).toHaveText('ההשתתפות כבר אושרה, אז צריך לכתוב סיבה לביטול.');
  await s.locator('[data-do=pay]').click();
  await expect(dialog(s)).toContainText('שילמתי');
  await must(producer.db.rpc('cancel', { p_id: id, p_reason: 'אין מקום' }));
  await button(dialog(s), 'שילמתי').click();
  await expect(s.locator('.toast')).toHaveText('ההשתתפות בוטלה בינתיים.');
  await expect(s.getByText('אין לך כרגע ירידים קרובים.')).toBeVisible();
  expect((await participation(id)).payment).toBe('unpaid');
});

test('what is sent while the live line is still opening is not missed', async ({ browser }) => {
  const { producer, stall, s } = await pair(browser, 'קו איטי');
  const fair = await makeFair(producer, 'יריד קו איטי');
  const me = await must(stall.db.from('stalls').select('id').eq('owner_id', stall.userId).single());
  // a slow connection: everything the server says on the live line takes three more seconds
  await s.routeWebSocket(/realtime/, (ws) => {
    const server = ws.connectToServer();
    ws.onMessage((m) => void setTimeout(() => server.send(m), 1500));
    server.onMessage((m) => void setTimeout(() => ws.send(m), 1500));
  });
  await s.goto('/');
  await s.getByRole('heading', { name: 'ירידים שמחפשים דוכנים' }).waitFor();
  await expect(s.locator('[data-unread]')).toHaveText('');
  await must(producer.db.rpc('invite_stall', { p_fair: fair, p_stall: me.id, p_note: '' }));
  await expect(s.locator('[data-unread]')).toHaveText('1', { timeout: 15_000 });
});

test('two loads of the messages at once still show what changed', async ({ browser }) => {
  const { producer, stall, s } = await pair(browser, 'שתי טעינות');
  const fair = await makeFair(producer, 'יריד שתי טעינות');
  const id = await ask(stall, fair);
  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  await must(producer.db.from('fairs').update({ start_time: '08:00' }).eq('id', fair).select('id'));
  let first = true;
  await s.route(API + 'rpc/inbox', async (route) => {
    const wait = first ? 1500 : 2500; // the second load starts when the live line opens, and ends last
    first = false;
    await slow(wait)(route);
  });
  await s.goto('/my');
  await expect(s.getByText(/השעות השתנו/)).toBeVisible();
});

/* ---------- pictures ---------- */
test('saving waits for pictures that are still on their way', async ({ browser }) => {
  const { stall, s } = await pair(browser, 'תמונות');
  await s.route('**/storage/v1/object/stall-photos/**', slow(1200));
  await s.goto('/profile/edit');
  const file = await picture(s);
  await s.getByLabel('העלאת לוגו').setInputFiles(file);
  await s.getByLabel('הוספת תמונות').setInputFiles([file, file]);
  await button(s, 'שמירת השינויים').click();
  await expect(s.getByText('הפרופיל נשמר')).toBeVisible();
  const saved = await must(stall.db.from('stalls').select('logo, photos').eq('owner_id', stall.userId).single());
  expect(saved.photos).toHaveLength(2);
  expect(saved.logo).toContain('/stall-photos/');
  // the see-through half is white, not black
  const pixel = await s.evaluate(async (src) => {
    const img = await createImageBitmap(await (await fetch(src)).blob());
    const c = new OffscreenCanvas(40, 40).getContext('2d')!;
    c.drawImage(img, 0, 0);
    return [...c.getImageData(35, 20, 1, 1).data];
  }, saved.logo);
  expect(Math.min(...pixel)).toBeGreaterThan(245);
});

test('"other" without a word is not saved as if nothing was chosen', async ({ browser }) => {
  const { stall, s } = await pair(browser, 'אחר');
  await s.goto('/profile/edit');
  await button(s, 'הוספה').click();
  await dialog(s).getByText('אחר', { exact: true }).click();
  await button(dialog(s), 'שמירה').click();
  await expect(s.getByText('צריך לכתוב מה מוכרים')).toBeVisible();
  await s.getByLabel('קטגוריה אחרת').fill('צעצועים מעץ');
  await button(dialog(s), 'שמירה').click();
  await button(s, 'שמירת השינויים').click();
  await expect(s.getByText('הפרופיל נשמר')).toBeVisible();
  expect(await must(stall.db.from('stalls').select('category_other').eq('owner_id', stall.userId).single())).toEqual({ category_other: 'צעצועים מעץ' });
});

test('a slow picture does not undo what was written meanwhile, and waits for the save', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות שער');
  const { page } = producer;
  await page.route('**/storage/v1/object/stall-photos/**', slow(1500));
  await page.goto('/fair/new');
  await page.getByLabel('שם היריד').fill('יריד שער');
  await page.getByLabel('תאריך', { exact: true }).fill(daysAhead(30));
  await page.getByLabel('עיר', { exact: true }).fill('חיפה');
  await button(page, 'המשך').click();
  await button(page, /^תמונה/).click();
  await page.getByLabel('העלאת תמונה שלי').setInputFiles(await picture(page));
  await button(dialog(page), 'שמירה').click();
  await expect(page.locator('.toast')).toHaveText('התמונה עוד עולה.');
  await expect(dialog(page).getByText('התמונה שלך')).toBeVisible();
  await button(dialog(page), 'שמירה').click();
  await button(page, /^טקסט/).first().click();
  await page.getByLabel('טקסט', { exact: true }).fill('הטקסט שלי');
  await chooseSizes(page, { M: '600' });
  await button(page, 'המשך').click();
  await expect(page.getByRole('heading', { name: 'מה חשוב לך לדעת על הדוכן?' })).toBeVisible();
  const [fair] = await must(producer.db.from('fairs').select('cover, blocks, stall_types(name, price)').eq('title', 'יריד שער'));
  expect(fair!.cover).toContain('/stall-photos/');
  expect(fair!.blocks[0].text).toBe('הטקסט שלי');
  expect(fair!.stall_types).toEqual([{ name: 'M', price: 600 }]);
});

test('a size taken off while the draft is being saved is gone from the fair too', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות סוגים');
  const { page } = producer;
  await page.goto('/fair/new');
  await page.getByLabel('שם היריד').fill('יריד סוגים');
  await page.getByLabel('תאריך', { exact: true }).fill(daysAhead(30));
  await page.getByLabel('עיר', { exact: true }).fill('חיפה');
  await button(page, 'המשך').click();
  await page.route(API + 'stall_types*', slow(600));
  const sent = page.waitForRequest((r) => r.method() === 'POST' && r.url().includes('stall_types') && r.postData()!.includes('"L"'));
  await chooseSizes(page, { S: '100', L: '100' });
  await sent;
  await page.locator('[data-do=sizes]').click();
  await dialog(page).getByRole('checkbox', { name: 'L', exact: true }).uncheck(); // its row is on the way to the database right now
  await button(dialog(page), 'שמירה').click();
  await expect(page.locator('[data-t=price]')).toHaveCount(1);
  await button(page, 'המשך').click();
  await expect(page.getByRole('heading', { name: 'מה חשוב לך לדעת על הדוכן?' })).toBeVisible();
  const [fair] = await must(producer.db.from('fairs').select('stall_types(name)').eq('title', 'יריד סוגים'));
  expect(fair!.stall_types).toEqual([{ name: 'S' }]);
});

/* ---------- two people at once ---------- */
test('a panel that became wrong closes, and the screen tells the truth', async ({ browser }) => {
  const { producer, stall, p, s } = await pair(browser, 'בו זמנית');
  const fair = await makeFair(producer, 'יריד בו זמנית');
  const id = await ask(stall, fair);

  await s.goto('/my');
  await button(s, 'ביטול בקשה').click();
  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  await button(dialog(s), 'ביטול הבקשה').click();
  await expect(dialog(s)).toHaveCount(0);
  await expect(s.getByText('אושרת, עוד לא שילמת')).toBeVisible();

  // the update that arrived while the panel was open is drawn when it closes
  await button(s, /^לתשלום/).click();
  await must(producer.db.rpc('set_payment', { p_id: id, p_payment: 'paid' }));
  await s.waitForTimeout(600);
  await s.keyboard.press('Escape');
  await expect(s.getByText('אושר ושולם')).toBeVisible();

  await p.goto(`/request/${id}`);
  await button(p, 'ביטול ההשתתפות').click();
  await must(stall.db.rpc('cancel', { p_id: id, p_reason: 'חולים' }));
  await dialog(p).locator('textarea').fill('סיבה');
  await button(dialog(p), 'ביטול ההשתתפות').click();
  await expect(p.getByText('הסיבה לביטול')).toBeVisible();
  await expect(p.getByText('חולים')).toBeVisible();
});

test('Back closes a panel and stays on its screen, also when news waited for the panel to close', async ({ browser }) => {
  const { producer, stall, s } = await pair(browser, 'חזרה');
  const id = await ask(stall, await makeFair(producer, 'יריד חזרה'));
  await s.goto('/');
  await s.locator('.tabbar').getByRole('link', { name: 'הירידים שלי' }).click();
  await button(s, 'ביטול בקשה').click();
  await expect(dialog(s)).toBeVisible();
  await s.waitForTimeout(1500); // the live line is open
  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  await s.waitForTimeout(1000); // the news is here, and waits
  await s.goBack();
  await expect(dialog(s)).toHaveCount(0);
  await expect(s.getByText('אושרת, עוד לא שילמת')).toBeVisible();
  await expect(s.getByRole('heading', { name: 'הירידים שלי', level: 1 })).toBeVisible();
  await expect(s).toHaveURL(/\/my$/);
});

test('a tap is not lost when news redraws the screen under the finger', async ({ browser }) => {
  const { producer, stall, p } = await pair(browser, 'אצבע');
  const fair = await makeFair(producer, 'יריד אצבע');
  const id = await ask(stall, fair);
  await p.goto(`/manage/${fair}`);
  const yes = p.getByRole('button', { name: 'אישור', exact: true });
  await yes.waitFor();
  await p.waitForTimeout(1500); // the live line is open
  const at = (await yes.boundingBox())!;
  await p.mouse.move(at.x + at.width / 2, at.y + at.height / 2);
  await p.mouse.down();
  await must(stall.db.rpc('send_message', { p_id: id, p_body: 'עוד משהו' }));
  await p.waitForTimeout(1000); // the news is here, and the finger is still down
  await p.mouse.up();
  await expect(p.getByText('טרם שולם').first()).toBeVisible();
  expect((await participation(id)).status).toBe('approved');
});

test('the request form is up to date, keeps what was typed, and Back only closes it', async ({ browser }) => {
  const { producer, stall, s } = await pair(browser, 'טופס');
  const question = { id: 'q1', text: 'צריכים חשמל?', type: 'yesno', options: [], required: true, categories: [] };
  const title = unique('יריד טופס');
  const fair = await makeFair(producer, title);
  await s.goto('/');
  await s.getByPlaceholder('שם יריד או עיר').fill(title);
  await s.getByRole('link', { name: new RegExp(title) }).click();
  await button(s, 'בקשה להצטרף').waitFor();
  await must(producer.db.from('fairs').update({ questions: [question] }).eq('id', fair).select('id'));
  await button(s, 'בקשה להצטרף').click();
  await expect(dialog(s).getByText('צריכים חשמל?')).toBeVisible(); // added after the page was opened
  await dialog(s).getByText('M', { exact: true }).click();
  await dialog(s).getByText('כן', { exact: true }).click();
  await dialog(s).locator('[name=note]').fill('היי לכם');
  await s.goBack();
  await expect(dialog(s)).toHaveCount(0);
  await expect(s).toHaveURL(`/fair/${fair}`);
  await button(s, 'בקשה להצטרף').click();
  await expect(dialog(s).getByRole('radio', { name: /^M/ })).toBeChecked();
  await expect(dialog(s).getByRole('radio', { name: 'כן' })).toBeChecked();
  await expect(dialog(s).locator('[name=note]')).toHaveValue('היי לכם');

  // the same stall asked from another tab meanwhile
  const id = await must(stall.db.rpc('request_join', { p_fair: fair, p_type: (await must(stall.db.from('stall_types').select('id').eq('fair_id', fair)))[0]!.id, p_answers: [{ id: 'q1', value: 'לא' }] }));
  await button(dialog(s), 'שליחת הבקשה').click();
  await expect(dialog(s)).toHaveCount(0);
  await expect(s.getByText('הבקשה נשלחה')).toBeVisible();
  expect((await participation((id as { id: number }).id)).status).toBe('pending');
});

test('a cancelled fair offers nothing to approve, and a finished one still takes a payment', async ({ browser }) => {
  const { producer, stall, p, s } = await pair(browser, 'אחרי');
  const [gone, over] = [await makeFair(producer, 'יריד שבוטל'), await makeFair(producer, 'יריד שעבר')];
  const [a, b] = [await ask(stall, gone), await ask(stall, over)];
  await must(producer.db.rpc('answer', { p_id: b, p_approve: true }));
  await must(producer.db.rpc('set_fair_status', { p_fair: gone, p_status: 'cancelled' }));
  await admin.from('fairs').update({ start_date: daysAhead(-2) }).eq('id', over);
  for (const path of [`/manage/${gone}`, `/request/${a}`]) {
    await p.goto(path);
    await expect(p.getByText('היריד בוטל').first()).toBeVisible();
    await expect(p.getByRole('button', { name: /^(אישור|דחייה)/ })).toHaveCount(0);
  }
  await p.goto(`/request/${b}`);
  await expect(button(p, 'ביטול ההשתתפות')).toHaveCount(0);
  await button(p, 'סימון כשולם').click();
  await expect(p.getByText('שולם', { exact: true })).toBeVisible();
  await s.goto('/my/history');
  await expect(s.getByText('היריד בוטל')).toBeVisible();
  for (const path of [`/fair/${over}/edit/details`, `/fair/${gone}/edit/page`]) {
    await p.goto(path);
    await expect(p).toHaveURL(/\/manage\//);
  }
});

/* ---------- conversations ---------- */
test('a conversation never loses words: while sending, when sending fails, when an approval arrives, when the line drops', async ({ browser }) => {
  const { producer, stall, s } = await pair(browser, 'צאט');
  const fair = await makeFair(producer, 'יריד צאט');
  const id = await ask(stall, fair);
  const lines: { close(): Promise<void> }[] = [];
  await s.routeWebSocket(/realtime/, (ws) => {
    ws.connectToServer();
    lines.push(ws);
  });
  await s.goto(`/chat/${id}`);
  const box = s.getByLabel('הודעה', { exact: true });

  await s.route(API + 'rpc/send_message', slow(700));
  await box.fill('ראשונה');
  await button(s, 'שליחה').click();
  await box.fill('שנייה');
  await expect(s.locator('.msg--mine')).toHaveText(/ראשונה/);
  await expect(box).toHaveValue('שנייה');

  // three quick ones while the first is still on its way: all of them go, in order
  await box.fill('אחת');
  await button(s, 'שליחה').click();
  await box.fill('שתיים');
  await box.press('Enter').then(() => button(s, 'שליחה').click()); // Enter sends only where there is a keyboard
  await box.fill('שלוש');
  await button(s, 'שליחה').click();
  await expect(box).toHaveValue('');
  await expect(s.locator('.msg--mine')).toHaveText([/ראשונה/, /אחת/, /שתיים/, /שלוש/]);
  await s.unroute(API + 'rpc/send_message');

  await box.fill('שנייה');
  await s.route(API + 'rpc/send_message', fail);
  await button(s, 'שליחה').click();
  await expect(s.getByText('משהו השתבש')).toBeVisible();
  await expect(box).toHaveValue('שנייה');
  await s.unroute(API + 'rpc/send_message');

  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  await expect(s.getByText('אושרת ליריד')).toBeVisible();
  await expect(s.locator('[data-head] .status')).toHaveText('אושרת, עוד לא שילמת');
  await expect(s.getByRole('link', { name: 'וואטסאפ' })).toBeVisible();
  await expect(box).toHaveValue('שנייה');

  // written and left: it waits
  await s.getByRole('link', { name: 'חזרה' }).click();
  await s.goto(`/chats`);
  await s.getByText('הפקות צאט').click();
  await expect(s.locator('[data-head]')).toBeVisible();

  // a message that was sent while the line was down
  const before = lines.length;
  await Promise.all(lines.map((l) => l.close()));
  await must(producer.db.rpc('send_message', { p_id: id, p_body: 'נשלחה כשלא היה קו' }));
  await expect(s.getByText('נשלחה כשלא היה קו')).toBeVisible({ timeout: 20_000 });
  expect(lines.length).toBeGreaterThan(before);
});

/* ---------- moving around ---------- */
test('Back closes what is open, and a double tap is one tap', async ({ browser }) => {
  const { producer, s } = await pair(browser, 'ניווט');
  const title = unique('יריד ניווט');
  const fair = await makeFair(producer, title, { blocks: [{ id: 'a', type: 'photos', photos: ['/photos/v1-1.jpg', '/photos/v1-2.jpg'] }, { id: 'b', type: 'types' }] });
  await s.goto('/');
  await s.getByPlaceholder('שם יריד או עיר').fill(title);
  await s.getByRole('link', { name: new RegExp(title) }).dblclick();
  await button(s, 'תמונה 1').click();
  await expect(dialog(s)).toBeVisible();
  await s.keyboard.press('Shift+Tab'); // stays inside the viewer
  expect(await s.evaluate(() => !!document.activeElement?.closest('.gallery'))).toBe(true);
  await s.goBack();
  await expect(dialog(s)).toHaveCount(0);
  await expect(s).toHaveURL(`/fair/${fair}`);
  await s.getByRole('link', { name: 'חזרה' }).click();
  await expect(s).toHaveURL('/');

  await s.getByRole('link', { name: 'הירידים שלי' }).click();
  await s.getByRole('link', { name: 'פרופיל' }).click();
  await s.getByRole('link', { name: 'הגדרות' }).click();
  await s.getByRole('heading', { name: 'הגדרות' }).waitFor();
  await s.locator('a.back').dblclick();
  await expect(s.getByRole('heading', { name: 'דוכן ניווט' })).toBeVisible();
  await expect(s).toHaveURL('/profile');
});

test('the second tap of a double tap never lands on the next screen', async ({ browser }) => {
  const { producer, stall, p, s } = await pair(browser, 'הקשה כפולה');
  // Timed inside the page, so a busy computer cannot turn it into two separate taps
  const twice = async (page: Page, what: ReturnType<typeof button>) => {
    const box = (await what.boundingBox())!;
    const gap = await page.evaluate(async ([x, y]) => {
      const tap = () => document.elementFromPoint(x!, y!)!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, detail: 1, clientX: x!, clientY: y! }));
      const from = performance.now();
      tap();
      await new Promise((r) => setTimeout(r, 300)); // the next screen is already there
      const took = performance.now() - from;
      if (took < 480) tap();
      return took;
    }, [box.x + box.width / 2, box.y + box.height / 2]);
    expect(gap).toBeLessThan(480);
    await page.waitForTimeout(600);
  };
  // "המשך" on the questions and "פרסום היריד" are the same button on the same spot
  const draft = await makeFair(producer, 'יריד הקשה כפולה');
  await admin.from('fairs').update({ status: 'draft', published_at: null }).eq('id', draft);
  await p.goto(`/fair/${draft}/edit/questions`);
  await p.getByRole('heading', { name: 'מה חשוב לך לדעת על הדוכן?' }).waitFor();
  await twice(p, button(p, 'המשך לפרסום'));
  await expect(button(p, 'פרסום היריד')).toBeVisible();
  expect((await admin.from('fairs').select('status').eq('id', draft).single()).data!.status).toBe('draft');
  await button(p, 'פרסום היריד').click(); // a moment later it works as usual
  await expect(p).toHaveURL(`/manage/${draft}`);

  // approving is not marking as paid
  const id = await ask(stall, draft);
  await p.goto(`/request/${id}`);
  await twice(p, p.getByRole('button', { name: /^אישור/ }).first());
  expect(await participation(id)).toMatchObject({ status: 'approved', payment: 'unpaid' });

  // opening a panel does not press what is inside it, and closing it does not press what is behind it
  const other = await makeFair(producer, 'יריד הקשה כפולה ב');
  await s.goto(`/fair/${other}`);
  await twice(s, button(s, 'בקשה להצטרף'));
  await expect(dialog(s)).toBeVisible();
  expect(await must(stall.db.from('participations').select('id').eq('fair_id', other))).toEqual([]);
});

test('building a fair: the way out, the way back, and what "my fairs" means', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות דרך');
  const { page } = producer;
  await page.getByRole('link', { name: 'הירידים שלי' }).click();
  await page.getByRole('link', { name: 'יריד חדש' }).click();
  await page.getByLabel('עיר', { exact: true }).fill('חיפה'); // no name yet
  await page.getByRole('link', { name: 'יציאה' }).click();
  await page.getByRole('link', { name: /יריד בלי שם/ }).click();
  await page.getByLabel('שם היריד').fill('יריד דרך');
  await page.getByLabel('תאריך', { exact: true }).fill(daysAhead(30));
  await button(page, 'המשך').click();
  await page.getByRole('link', { name: 'חזרה' }).click();
  await page.getByLabel('שם היריד').waitFor();
  await page.getByRole('link', { name: 'יציאה' }).click();
  await expect(page).toHaveURL('/my');
  await page.getByRole('link', { name: /יריד דרך/ }).click();
  await button(page, 'המשך').click();
  await button(page, /^גודלי דוכנים/).click();

  // a size without a price, prices that are not prices, dimensions in centimetres
  await page.locator('[data-do=sizes]').click();
  const sizes = page.getByRole('dialog', { name: 'גודלי דוכנים' });
  await sizes.getByRole('checkbox', { name: 'M', exact: true }).check();
  for (const price of ['', '-50', '99999999999']) {
    await sizes.locator('[data-t=price]:visible').fill(price);
    await button(sizes, 'שמירה').click();
    await expect(page.locator('.toast')).toContainText(price ? 'המחיר בשקלים שלמים' : 'חסר מחיר לגודל M');
    await expect(sizes.locator('[data-t=price]:visible')).toBeFocused();
  }
  await sizes.locator('[data-t=price]:visible').fill('0');
  await sizes.locator('[data-t=widthCm]:visible').fill('250');
  await button(sizes, 'שמירה').click();
  await expect(page.locator('.toast')).toContainText('המידות במטרים');
  await sizes.locator('[data-t=widthCm]:visible').fill('2.5');
  await button(sizes, 'שמירה').click();
  await expect(sizes).toHaveCount(0);

  // the same mistakes on the page itself
  await page.locator('[data-t=price]').fill('-50');
  await button(page, 'המשך').click();
  await expect(page.locator('.toast')).toContainText('חסר מחיר לגודל M');
  await expect(page.locator('[data-t=price]')).toBeFocused();
  await page.locator('[data-t=price]').fill('0');
  await page.locator('[data-t=widthCm]').fill('250');
  await button(page, 'המשך').click();
  await expect(page.locator('.toast')).toContainText('המידות במטרים');
  await page.goBack(); // leaving now would lose it, so it asks
  await button(dialog(page), 'להישאר כאן').click();
  await page.locator('[data-t=widthCm]').fill('2.5');
  await button(page, 'המשך').click();

  // only for some categories, but which?
  await button(page, /שאלה משלי/).click();
  await page.locator('[data-q=text]').fill('כמה מתלים?');
  await page.getByText('רק קטגוריות מסוימות').click();
  await button(page, 'המשך לפרסום').click();
  await expect(page.getByText('צריך לסמן לפחות קטגוריה אחת')).toBeVisible();
  await dialog(page).waitFor({ state: 'detached' });
  await page.locator('[data-audience] .tile--add').click();
  await dialog(page).getByText('תכשיטים', { exact: true }).click();
  await button(dialog(page), 'שמירה').click();
  await button(page, 'המשך לפרסום').click();
  await button(page, 'פרסום היריד').click();
  await expect(page.getByRole('navigation', { name: 'ניהול היריד' })).toBeVisible();
  await page.getByRole('link', { name: 'מפה' }).click();
  await page.getByRole('link', { name: 'עמוד', exact: true }).click();
  await page.getByRole('link', { name: 'הירידים שלי' }).first().click();
  await expect(page).toHaveURL('/my');
  expect(producer.errors).toEqual([]);
});

test('leaving a step that could not be saved asks first, and nothing is lost by staying', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות שמירה');
  const { page } = producer;
  const title = unique('יריד שמירה');
  await page.goto('/fair/new');
  await page.getByLabel('שם היריד').fill(title);
  await page.getByLabel('תאריך', { exact: true }).fill(daysAhead(30));
  await page.getByLabel('עיר', { exact: true }).fill('חיפה');
  await button(page, 'המשך').click();
  await button(page, /^טקסט/).first().click();
  await page.route(API + 'fairs?*', (r) => (r.request().method() === 'PATCH' ? fail(r) : r.continue()));
  await page.getByLabel('טקסט', { exact: true }).fill('חשוב מאוד');
  await page.goBack();
  await button(dialog(page), 'להישאר כאן').click();
  await expect(page.getByLabel('טקסט', { exact: true })).toHaveValue('חשוב מאוד');
  await page.unroute(API + 'fairs?*');
  await page.getByRole('link', { name: 'חזרה' }).click();
  await expect(page.getByLabel('שם היריד')).toHaveValue(title);
  const [fair] = await must(producer.db.from('fairs').select('id, blocks').eq('title', title));
  expect(fair!.blocks[0].text).toBe('חשוב מאוד');

  // the end date: missing, or before the start
  await page.getByText('יריד של כמה ימים').click();
  await page.getByLabel('עד תאריך').fill(daysAhead(20));
  await button(page, 'המשך').click();
  await expect(page.getByText('חסר תאריך סיום')).toBeVisible();
  await page.getByLabel('עד תאריך').fill(daysAhead(31));

  // published from another tab: this one must not go on saving over it
  await must(producer.db.from('stall_types').insert({ fair_id: fair!.id, name: 'ביתן', price: 5, position: 0 }).select());
  await page.waitForTimeout(1000);
  await must(producer.db.rpc('set_fair_status', { p_fair: fair!.id, p_status: 'open' }));
  await page.getByLabel('כתובת').fill('רחוב אחר');
  await expect(page.getByText('כבר פורסמה או נמחקה')).toBeVisible();
  await expect(button(page, 'שמירת השינויים')).toBeVisible();
  expect((await must(producer.db.from('fairs').select('address').eq('id', fair!.id).single())).address).toBe('');
});

test('editing a published fair: another tab, an empty link, unsaved changes', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות עריכה');
  const { page } = producer;
  const fair = await makeFair(producer, 'יריד עריכה');
  await page.goto(`/manage/${fair}/page`);
  await page.getByRole('link', { name: /^עמוד היריד/ }).click();
  await button(page, /^גודלי דוכנים/).click();
  await must(producer.db.from('stall_types').insert({ fair_id: fair, name: 'מטאב אחר', price: 900, position: 5 }).select());
  await page.locator('[data-t=price]').first().fill('450');
  await page.goBack();
  await button(dialog(page), 'להישאר כאן').click();
  await button(page, 'שמירת השינויים').click();
  await expect(page).toHaveURL(`/manage/${fair}/page`);
  const types = await must(producer.db.from('stall_types').select('name, price').eq('fair_id', fair).order('position'));
  expect(types).toEqual([{ name: 'S', price: 450 }, { name: 'M', price: 600 }, { name: 'מטאב אחר', price: 900 }]);
  await page.getByRole('link', { name: 'הירידים שלי' }).first().click();
  await expect(page).toHaveURL('/my');

  const link = await makeFair(producer, 'יריד קישור ריק');
  await must(producer.db.from('fairs').update({ external_url: 'https://example.com/form' }).eq('id', link).select('id'));
  await page.goto(`/fair/${link}/edit/page`);
  await page.getByLabel('קישור להרשמה').fill('');
  await button(page, 'שמירת השינויים').click();
  await expect(page.getByText('חסר: קישור תקין להרשמה')).toBeVisible();
});

test('the map: a name typed and then a drag, an occupied spot, and leaving without saving', async ({ browser }) => {
  const { producer, stall, p } = await pair(browser, 'מפה');
  const fair = await makeFair(producer, 'יריד מפה');
  const id = await ask(stall, fair);
  await must(producer.db.rpc('answer', { p_id: id, p_approve: true }));
  await p.goto(`/manage/${fair}/map`);
  await p.getByRole('link', { name: 'בניית מפה' }).click();
  await button(p, 'דוכן S').click();
  await button(p, /אזור עם שם/).click();
  await p.getByLabel('שם האזור').fill('במה מרכזית');
  const spot = (await p.locator('[data-place]').filter({ hasText: '1' }).first().boundingBox())!;
  await p.mouse.move(spot.x + 5, spot.y + 5);
  await p.mouse.down();
  await p.mouse.move(spot.x + 60, spot.y + 60, { steps: 4 });
  await p.mouse.up();
  await expect(p.locator('.map-area')).toHaveText('במה מרכזית');
  await p.goBack();
  await button(dialog(p), 'להישאר כאן').click();
  await button(p, 'שמירה').click();
  await expect(p.getByRole('link', { name: 'עריכת המפה' })).toBeVisible();
  await expect(p.getByText('במה מרכזית')).toBeVisible();

  await button(p, /מקום 1/).click();
  await button(dialog(p), /דוכן מפה/).click();
  await expect(button(p, /מקום 1 תפוס/)).toBeVisible();
  await p.getByRole('link', { name: 'עריכת המפה' }).click();
  await p.getByRole('heading', { name: 'עריכת המפה' }).waitFor();
  const taken = (await p.getByRole('button', { name: /מקום 1/ }).boundingBox())!;
  await p.mouse.click(taken.x + 4, taken.y + 4);
  await button(p, 'מחיקה').click();
  await expect(p.getByText('במקום 1 עומד דוכן')).toBeVisible();
  await expect(p.getByRole('button', { name: /מקום 1/ })).toBeVisible();

  // A keyboard presses a place without a pointer
  await p.locator('.map-area').focus();
  await p.keyboard.press('Enter');
  await expect(p.getByLabel('שם האזור')).toHaveValue('במה מרכזית');
  await p.getByLabel('שם האזור').fill('כניסה');
  // The last message does not lie over the buttons of the panel that opens now
  await p.locator('[data-place]').filter({ hasText: '1' }).focus();
  await p.keyboard.press('Enter');
  await button(p, 'מחיקה').click();
  await expect(p.locator('.toast')).toHaveText(/במקום 1 עומד דוכן/);
  await p.goBack();
  await expect(button(dialog(p), 'לצאת בלי לשמור')).toBeVisible();
  await expect(p.locator('.toast')).toHaveCount(0, { timeout: 1500 });
  await button(dialog(p), 'לצאת בלי לשמור').click();

  // Nothing is offered for a fair that was cancelled
  await must(producer.db.rpc('set_fair_status', { p_fair: fair, p_status: 'cancelled' }).then((r) => ({ ...r, data: true })));
  await p.goto(`/manage/${fair}`);
  await expect(p.getByText('דוכן מפה')).toBeVisible();
  await expect(button(p, /שיתוף/)).toHaveCount(0);
  await expect(p.getByRole('link', { name: 'הודעת פתיחה לקבוצה' })).toHaveCount(0);
  await p.goto('/my');
  await expect(p.getByRole('heading', { name: 'עברו' })).toBeVisible();
  await expect(p.getByRole('link', { name: /יריד מפה/ })).toContainText('בוטל');
});

test('a role that somebody counts on stays', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות תפקיד');
  const { page } = producer;
  await makeFair(producer, 'יריד תפקיד');
  await page.goto('/settings');
  await page.getByLabel(/^דוכן/).click();
  await expect(page.getByText('יש לך יריד שפורסם ועוד לא היה')).toBeVisible();
  await expect(page.getByLabel(/^מפיק/)).toBeChecked();
});

test('long words break and nothing is pushed off the screen @layout', async ({ browser }) => {
  const { producer, p, s } = await pair(browser, 'ארוך');
  const long = 'W'.repeat(110);
  const fair = await makeFair(producer, long, { address: long, blocks: [{ id: 'a', type: 'text', text: `https://example.com/${long}` }, { id: 'b', type: 'types' }] });
  await s.goto(`/fair/${fair}`);
  await expect(button(s, 'שיתוף')).toBeInViewport({ ratio: 1 });
  await p.goto(`/manage/${fair}`);
  await expect(button(p, 'שיתוף')).toBeInViewport({ ratio: 1 });
});

test('sharing: the menu of the phone, and a copied link when it is refused @touch', async ({ browser }) => {
  const producer = await person(browser);
  await becomeProducer(producer, 'הפקות שיתוף');
  const fair = await makeFair(producer, 'יריד לשיתוף');
  const { page } = producer;
  await page.addInitScript(() => {
    const w = window as unknown as { refuse: string; log: string[] };
    w.log = [];
    const put = (on: object, name: string, value: unknown) => Object.defineProperty(on, name, { configurable: true, value });
    put(navigator, 'share', (d: ShareData) => {
      w.log.push(`share ${d.title} ${new URL(d.url!).pathname}`);
      return w.refuse ? Promise.reject(new DOMException('no', w.refuse)) : Promise.resolve();
    });
    put(navigator, 'clipboard', { writeText: async (t: string) => void w.log.push(`copy ${new URL(t).pathname}`) });
  });
  await page.goto(`/fair/${fair}`);
  const press = async (refuse: string) => {
    await page.evaluate((r) => Object.assign(window, { refuse: r, log: [] }), refuse);
    await page.getByRole('button', { name: 'שיתוף' }).first().click();
    await page.waitForTimeout(200);
    return page.evaluate(() => (window as unknown as { log: string[] }).log);
  };
  const menu = `share יריד לשיתוף /fair/${fair}`;
  expect(await press('')).toEqual([menu]);
  expect(await press('AbortError')).toEqual([menu]);
  await expect(page.locator('.toast')).toHaveCount(0);
  expect(await press('NotAllowedError')).toEqual([menu, `copy /fair/${fair}`]);
  await expect(page.locator('.toast')).toHaveText('הקישור הועתק');
  expect(producer.errors).toEqual([]);
});
