/**
 * Every action in docs/user-actions.md, section by section, with real users:
 *   P  – a fair producer
 *   V  – a stall owner
 *   N  – a newcomer with nothing (empty states, full fair)
 * Runs once on a phone (taps) and once on a desktop (clicks). Everything it creates is deleted at the end.
 */
import { expect, test } from '@playwright/test';
import {
  NINE_PHOTOS,
  PHOTOS,
  asRole,
  cleanupUser,
  emptyUser,
  createFair,
  expectNoSidewaysScroll,
  dayKey,
  fairForm,
  fillFair,
  gallery,
  isoIn,
  newUser,
  pageErrors,
  open,
  press,
  producerPanel,
  producerTab,
  specForm,
  storedPhotos,
  toast,
  vendorPanel,
  vendorTab,
  type User,
} from './helpers';

test.describe.configure({ mode: 'serial' });

let P: User;
let V: User;
let N: User;
let tag = '';
const fair = { a: '', b: '', c: '' };
let stall = '';

test.beforeAll(async ({ browser }, info) => {
  tag = `E2E-${info.project.name}-${Date.now().toString(36)}`;
  fair.a = `${tag} יריד א`;
  fair.b = `${tag} יריד ב`;
  fair.c = `${tag} יריד ג`;
  stall = `${tag} דוכן`;
  P = await newUser(browser, info, 'producer');
  V = await newUser(browser, info, 'vendor');
  N = await newUser(browser, info, 'newcomer');
  // a previous run that stopped half way may have left data behind
  for (const u of [P, V, N]) await emptyUser(u);
});

test.afterAll(async () => {
  await cleanupUser(P);
  await cleanupUser(V);
  await cleanupUser(N);
});

/* ================================================================ 1. General */

test.describe('1. general', () => {
  test('role switch shows each screen and jumps to the top', async () => {
    const { page } = P;
    await page.evaluate(() => window.scrollTo(0, 1500));
    await asRole(P, 'vendor');
    await expect(page.locator('#producer-panel')).toBeHidden();
    await expect(page.getByRole('heading', { name: /כל הירידים במקום אחד/ })).toBeVisible();
    expect(await page.evaluate(() => window.scrollY)).toBeLessThan(5);
    await asRole(P, 'producer');
    await expect(page.locator('#vendor-panel')).toBeHidden();
    await expect(page.locator('header [data-role=producer]')).toHaveAttribute('aria-pressed', 'true');
  });

  test('logo scrolls to the top', async () => {
    const { page } = P;
    await page.evaluate(() => window.scrollTo(0, 2000));
    await press(P, page.locator('header [data-home]'));
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(5);
  });

  test('header "new fair" opens the fair form, also from the stall-owner screen', async () => {
    const { page } = P;
    await asRole(P, 'vendor');
    await press(P, page.locator('header [data-open-fair]'));
    await expect(fairForm(page)).toBeVisible();
    await expect(page.locator('header [data-role=producer]')).toHaveAttribute('aria-pressed', 'true');
    await expect(fairForm(page).locator('#fair-title')).toHaveText('פתיחת יריד חדש');
    await press(P, fairForm(page).locator('[data-cancel]'));
    await expect(fairForm(page)).toBeHidden();
  });

  test('skip link appears on keyboard focus and jumps to the content', async () => {
    test.skip(P.touch, 'keyboard only');
    const { page } = P;
    await open(page); // start keyboard navigation from the top of a fresh page
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'דילוג לתוכן' });
    await expect(skip).toBeFocused();
    await expect(skip).toBeInViewport();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);
  });

  test('every way of closing a dialog works and the page stays still behind it', async () => {
    const { page } = P;
    const form = fairForm(page);
    const openForm = async () => {
      await press(P, page.locator('header [data-open-fair]'));
      await expect(form).toBeVisible();
    };
    const locked = () => page.evaluate(() => document.documentElement.classList.contains('modal-open'));

    // open without the test tool scrolling the page, to check the page keeps its place
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.locator('header [data-open-fair]').dispatchEvent('click');
    await expect(form).toBeVisible();
    const y = await page.evaluate(() => window.scrollY);
    expect(y).toBe(600);
    expect(await locked()).toBe(true);
    await expectNoSidewaysScroll(page);
    // scroll inside the form: the X stays on screen
    await form.evaluate((f) => (f.scrollTop = f.scrollHeight));
    await expect(form.locator('[data-close]')).toBeInViewport();
    await expect(form.locator('[data-submit]')).toBeInViewport();
    // X
    await form.locator('[data-close]').dispatchEvent('click');
    await expect(form).toBeHidden();
    expect(await locked()).toBe(false);
    expect(await page.evaluate(() => window.scrollY)).toBe(y);
    // backdrop
    await openForm();
    await page.locator('.overlay:not([hidden])').click({ position: { x: 10, y: 10 } });
    await expect(form).toBeHidden();
    // browser / phone back button
    await openForm();
    await page.goBack();
    await expect(form).toBeHidden();
    await expect(page).toHaveURL(/^http:\/\/localhost:5173\/(#main)?$/); // still on the site
    // Escape
    if (!P.touch) {
      await openForm();
      await page.keyboard.press('Escape');
      await expect(form).toBeHidden();
    }
    // reopening starts at the top
    await openForm();
    expect(await form.evaluate((f) => f.scrollTop)).toBe(0);
    await press(P, form.locator('[data-cancel]'));
    await expect(form).toBeHidden();
    // back after closing does not leave the site or reopen anything
    expect(await locked()).toBe(false);
  });

  test('on a phone the keyboard does not pop up when a dialog opens; on a desktop the first field is focused', async () => {
    const { page } = P;
    await press(P, page.locator('header [data-open-fair]'));
    if (P.touch) await expect(fairForm(page).locator('#fair-name')).not.toBeFocused();
    else await expect(fairForm(page).locator('#fair-name')).toBeFocused();
    await press(P, fairForm(page).locator('[data-cancel]'));
  });

  test('no sideways scrolling on any screen', async () => {
    const { page } = P;
    for (const [role, tabs] of [
      ['producer', ['catalog', 'fairs']],
      ['vendor', ['board', 'myfairs', 'profile']],
    ] as const) {
      await asRole(P, role);
      for (const t of tabs) {
        await press(P, page.locator(`#${role}-panel [data-tab=${t}]`));
        expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
          await page.evaluate(() => window.innerWidth),
        );
        await page.evaluate(() => window.scrollTo(300, window.scrollY));
        expect(await page.evaluate(() => window.scrollX)).toBe(0);
        await page.evaluate(() => window.scrollTo(-300, window.scrollY));
        expect(await page.evaluate(() => window.scrollX)).toBe(0);
      }
    }
    await asRole(P, 'producer');
  });
});

/* ================================================================ 2.1–2.3 Producer: hero and catalog (no fair yet) */

test.describe('2. producer catalog', () => {
  test('hero shows counts and "to the catalog" goes to the catalog tab', async () => {
    const { page } = N;
    await asRole(N, 'producer');
    const stalls = Number(await page.locator('[data-stat-stalls]').textContent());
    expect(stalls).toBeGreaterThan(0);
    await expect(page.locator('[data-ticket]')).toContainText('עוד אין לך יריד');
    await press(N, page.locator('[data-go=catalog]'));
    await expect(producerPanel(page).locator('[data-tab=catalog]')).toHaveAttribute('aria-selected', 'true');
    await expect(producerPanel(page).locator('[data-results]')).toHaveText(`כל ${stalls} הדוכנים`);
  });

  test('ticket "open a fair" and hero "new fair" open the fair form', async () => {
    const { page } = N;
    await press(N, page.locator('[data-ticket] [data-open-fair]'));
    await expect(fairForm(page)).toBeVisible();
    await press(N, fairForm(page).locator('[data-close]'));
    await press(N, page.locator('section [data-open-fair]').first());
    await expect(fairForm(page)).toBeVisible();
    await press(N, fairForm(page).locator('[data-close]'));
  });

  test('category, search, region, price and power filters narrow the list and combine', async () => {
    const { page } = N;
    const panel = producerPanel(page);
    const results = panel.locator('[data-results]');
    const cards = panel.locator('[data-grid] .stall');
    const total = await cards.count();

    await press(N, panel.locator('[data-cat="תכשיטים"]'));
    await expect(panel.locator('[data-cat="תכשיטים"]')).toHaveAttribute('aria-pressed', 'true');
    const jewels = await cards.count();
    expect(jewels).toBeGreaterThan(0);
    expect(jewels).toBeLessThan(total);
    for (const card of await cards.all()) await expect(card).toContainText('תכשיטים');
    await expect(results).toHaveText(`מוצגים ${jewels} מתוך ${total} דוכנים`);
    await expect(panel.locator('[data-clear]').first()).toBeVisible();
    await press(N, panel.locator('[data-cat="all"]'));
    await expect(cards).toHaveCount(total);

    // search by city
    await panel.locator('#filter-query').fill('תל אביב');
    await expect.poll(() => cards.count()).toBeLessThan(total);
    for (const card of await cards.all()) await expect(card).toContainText('תל אביב');
    // search by a category name
    await panel.locator('#filter-query').fill('קרמיקה');
    await expect.poll(() => cards.count()).toBeGreaterThan(0);
    await panel.locator('#filter-query').fill('');
    await expect(cards).toHaveCount(total);

    await panel.locator('#filter-region').selectOption('הדרום');
    await expect(results).toContainText('מוצגים'); // wait for the list to redraw
    for (const card of await cards.all()) await expect(card).toContainText('הדרום');
    await panel.locator('#filter-region').selectOption('all');

    await panel.locator('#filter-price').fill('30');
    await expect.poll(() => cards.count()).toBeLessThan(total);
    for (const card of await cards.all()) {
      const price = (await card.locator('dd.tabnums').textContent())!;
      expect(Number(price.match(/\d+/)![0])).toBeLessThanOrEqual(30);
    }
    await panel.locator('#filter-price').fill('');

    await panel.locator('#filter-power').selectOption('yes');
    await expect(results).toContainText('מוצגים');
    const withPower = await results.textContent();
    for (const card of await cards.all()) await expect(card).toContainText('צריך חשמל');
    await panel.locator('#filter-power').selectOption('no');
    await expect(results).not.toHaveText(withPower!);
    for (const card of await cards.all()) await expect(card).toContainText('בלי חשמל');

    // clear button resets everything
    await press(N, panel.locator('[data-clear]').first());
    await expect(cards).toHaveCount(total);
    await expect(panel.locator('#filter-power')).toHaveValue('all');
    await expect(panel.locator('[data-clear]').first()).toBeHidden();
  });

  test('no match shows the empty box, whose button clears the filters', async () => {
    const { page } = N;
    const panel = producerPanel(page);
    await panel.locator('#filter-query').fill('אין-כזה-דוכן-בכלל');
    await expect(panel.locator('[data-empty]')).toBeVisible();
    await press(N, panel.locator('[data-empty] [data-clear]'));
    await expect(panel.locator('[data-empty]')).toBeHidden();
    await expect(panel.locator('#filter-query')).toHaveValue('');
  });

  test('gallery: open from cover and thumbnail, arrows, thumbnails, keys, swipe, close', async () => {
    const { page } = N;
    const card = producerPanel(page).locator('[data-grid] .stall').filter({ has: page.locator('[data-idx="2"]') }).first();
    await press(N, card.locator('[data-idx="0"]'));
    const g = gallery(page);
    await expect(g).toBeVisible();
    const count = g.locator('[data-count]');
    const total = Number((await count.textContent())!.split('/')[1]);
    await expect(count).toHaveText(`1 / ${total}`);
    await expect(g.locator('[data-meta]')).toContainText('דוכן');
    await expectNoSidewaysScroll(page);
    await press(N, g.locator('[data-next]'));
    await expect(count).toHaveText(`2 / ${total}`);
    await press(N, g.locator('[data-prev]'));
    await press(N, g.locator('[data-prev]'));
    await expect(count).toHaveText(`${total} / ${total}`); // wraps around
    await press(N, g.locator('[data-thumb="1"]'));
    await expect(count).toHaveText(`2 / ${total}`);
    if (!N.touch) {
      await page.keyboard.press('ArrowLeft');
      await expect(count).toHaveText(`3 / ${total}`);
      await page.keyboard.press('ArrowRight');
      await expect(count).toHaveText(`2 / ${total}`);
    } else {
      const box = (await g.locator('[data-img]').boundingBox())!;
      const swipe = async (from: number, to: number) => {
        await g.locator('[data-img]').dispatchEvent('touchstart', { touches: [{ identifier: 1, clientX: from, clientY: box.y + 50 }] });
        await g.locator('[data-img]').dispatchEvent('touchend', { changedTouches: [{ identifier: 1, clientX: to, clientY: box.y + 50 }] });
      };
      await swipe(box.x + 50, box.x + 250);
      await expect(count).toHaveText(`3 / ${total}`);
      await swipe(box.x + 250, box.x + 50);
      await expect(count).toHaveText(`2 / ${total}`);
    }
    await press(N, g.locator('[data-close]'));
    await expect(g).toBeHidden();
    // opening from a thumbnail starts at that photo
    await press(N, card.locator('[data-idx="2"]'));
    await expect(count).toHaveText(`3 / ${total}`);
    await page.goBack();
    await expect(g).toBeHidden();
  });

  test('invite without a fair asks to open one first', async () => {
    const { page } = N;
    await press(N, producerPanel(page).locator('[data-invite]').first());
    await expect(toast(page)).toContainText('קודם פותחים יריד');
    await expect(fairForm(page)).toBeVisible();
    await press(N, fairForm(page).locator('[data-cancel]'));
    await expect(producerPanel(page).locator('[data-target] [data-open-fair]')).toBeVisible();
  });

  test('"my fairs" with no fair shows the empty box with a new-fair button', async () => {
    const { page } = N;
    await producerTab(N, 'fairs');
    await expect(producerPanel(page)).toContainText('עוד אין לך ירידים');
    await press(N, producerPanel(page).locator('[data-new]'));
    await expect(fairForm(page)).toBeVisible();
    await press(N, fairForm(page).locator('[data-cancel]'));
  });
});

/* ================================================================ 4. Fair form */

test.describe('4. fair form', () => {
  test('required fields and rules are checked before saving', async () => {
    const { page } = P;
    const form = fairForm(page);
    await press(P, page.locator('header [data-open-fair]'));
    await expect(form.locator('#fair-date')).toHaveValue(/\d{4}-\d{2}-\d{2}/);
    expect(await form.locator('#fair-date').getAttribute('min')).toBe(isoIn(0));
    await form.locator('#fair-date').fill('');
    await press(P, form.locator('[data-submit]'));
    await expect(form.locator('[data-error]')).toContainText('שם היריד');
    await expect(form.locator('[data-error]')).toContainText('כתובת');
    await expect(form.locator('[data-error]')).toContainText('תאריך');
    await fillFair(P, { title: 'x', address: 'y', date: isoIn(10), start: '15:00', end: '12:00' });
    await press(P, form.locator('[data-submit]'));
    await expect(form.locator('[data-error]')).toContainText('שעת סיום אחרי הפתיחה');
    await fillFair(P, { title: 'x', start: '10:00', end: '17:00', endDate: isoIn(8) });
    await press(P, form.locator('[data-submit]'));
    await expect(form.locator('[data-error]')).toContainText('תאריך סיום אחרי ההתחלה');
    await expectNoSidewaysScroll(page); // both date pickers shown side by side
    await press(P, form.locator('#fair-multi'));
    await expect(form.locator('[data-end-date]')).toBeHidden();
    await fillFair(P, { title: 'x', pay: 'http://not-secure.example' });
    await press(P, form.locator('[data-submit]'));
    await expect(form.locator('[data-error]')).toContainText('קישור תשלום תקין');
    await press(P, form.locator('[data-cancel]'));
  });

  test('city autocomplete fills the region; an unknown place asks for one', async () => {
    const { page } = P;
    const form = fairForm(page);
    await press(P, page.locator('header [data-open-fair]'));
    await form.locator('#fair-city').fill('רעננה');
    await expect(form.locator('[data-region-hint]')).toContainText('השרון');
    await expect(form.locator('[data-region-pick]')).toBeHidden();
    await form.locator('#fair-city').fill('באר שב');
    await expect(form.locator('[data-region-hint]')).toContainText('הדרום');
    await form.locator('#fair-city').fill('כפר שלא קיים');
    await expect(form.locator('[data-region-pick]')).toBeVisible();
    await expect(form.locator('[data-region-hint]')).toContainText('יישוב שלא ברשימה');
    expect(await page.locator('#city-options option').count()).toBeGreaterThan(1000);
    await press(P, form.locator('[data-cancel]'));
  });

  test('cover photo: pick, preview, remove', async () => {
    const { page } = P;
    const form = fairForm(page);
    await press(P, page.locator('header [data-open-fair]'));
    await form.locator('#fair-cover').setInputFiles(PHOTOS[0]!);
    await expect(form.locator('[data-cover-preview] img')).toBeVisible();
    await expect(form.locator('[data-cover-clear]')).toBeVisible();
    await press(P, form.locator('[data-cover-clear]'));
    await expect(form.locator('[data-cover-preview] img')).toHaveCount(0);
    await press(P, form.locator('[data-cancel]'));
    // reopening gives an empty form
    await press(P, page.locator('header [data-open-fair]'));
    await expect(form.locator('#fair-name')).toHaveValue('');
    await expect(form.locator('[data-cover-preview] img')).toHaveCount(0);
    await press(P, form.locator('[data-cancel]'));
  });

  test('create a two-day fair with every field', async () => {
    const { page } = P;
    await createFair(P, {
      title: fair.a,
      cover: PHOTOS[1],
      city: 'רעננה',
      address: 'פארק רעננה',
      date: isoIn(20),
      endDate: isoIn(21),
      start: '10:00',
      end: '18:00',
      stalls: '10',
      price: '150',
      priceNote: 'כולל שולחן',
      categories: ['תכשיטים', 'אמנות וקרמיקה'],
      description: 'יריד בדיקה',
      phone: '050-1111111',
      pay: 'https://example.com/pay',
    });
    await expect(toast(page)).toContainText(`היריד "${fair.a}" נפתח`);
    const card = producerPanel(page).locator('.bg-primary').first();
    await expect(card).toContainText('רעננה');
    await expect(card).toContainText('150 ₪ לדוכן');
    await expect(card).toContainText('כולל שולחן');
    await expect(card).toContainText('בכל יום');
    await expect(card.locator('img')).toBeVisible();
    await expect(producerPanel(page).locator('#pay-link')).toHaveValue('https://example.com/pay');
    // hero ticket now shows the fair, and its "manage" button opens the dashboard
    await expect(page.locator('[data-ticket]')).toContainText(fair.a);
    await producerTab(P, 'catalog');
    await press(P, page.locator('[data-ticket] [data-go=fairs]'));
    await expect(producerPanel(page).locator('[data-tab=fairs]')).toHaveAttribute('aria-selected', 'true');
    // the toast goes away by itself
    await expect(toast(page)).toBeHidden({ timeout: 6_000 });
  });

  test('edit the fair: fields come prefilled and changes are saved', async () => {
    const { page } = P;
    const form = fairForm(page);
    await press(P, producerPanel(page).locator('[data-edit]'));
    await expect(form.locator('#fair-title')).toHaveText('עריכת היריד');
    await expect(form.locator('#fair-name')).toHaveValue(fair.a);
    await expect(form.locator('#fair-city')).toHaveValue('רעננה');
    await expect(form.locator('#fair-multi')).toBeChecked();
    await expect(form.locator('#fair-date-end')).toHaveValue(isoIn(21));
    await expect(form.locator('#fair-price')).toHaveValue('150');
    await expect(form.locator('#fair-phone')).toHaveValue(/1111111/);
    await expect(form.locator('[data-cover-preview] img')).toBeVisible();
    await expect(form.locator('[data-delete]')).toBeVisible();
    await form.locator('#fair-price').fill('120');
    const before = await storedPhotos(P);
    await form.locator('#fair-cover').setInputFiles(PHOTOS[0]!); // replace the cover
    await press(P, form.locator('[data-submit]'));
    await expect(form).toBeHidden();
    await expect(toast(page)).toContainText('היריד עודכן');
    await expect(producerPanel(page).locator('.bg-primary').first()).toContainText('120 ₪ לדוכן');
    // the old cover is gone from Storage, the new one is there
    expect(await storedPhotos(P)).toBe(before);
  });

  test('two more fairs: one with a single spot, one to delete', async () => {
    await createFair(P, { title: fair.b, address: 'רחוב הבדיקה 1', city: 'חיפה', date: isoIn(25), stalls: '1', price: '0' });
    await createFair(P, { title: fair.c, address: 'רחוב הבדיקה 2', city: 'אילת', date: isoIn(30), cover: PHOTOS[2] });
    const pills = producerPanel(P.page).locator('[data-fair]');
    await expect(pills).toHaveCount(3);
    await press(P, pills.filter({ hasText: fair.a }));
    await expect(producerPanel(P.page).locator('h2', { hasText: fair.a })).toBeVisible();
  });

  test('identity and fairs survive a reload', async () => {
    await open(P.page);
    await producerTab(P, 'fairs');
    await expect(producerPanel(P.page).locator('[data-fair]')).toHaveCount(3);
  });
});

/* ================================================================ 3. Stall owner without a profile */

test.describe('3. stall owner, no profile yet', () => {
  test('hero buttons go to the board and the profile', async () => {
    const { page } = V;
    await asRole(V, 'vendor');
    await press(V, page.locator('[data-tab-go=board]').first());
    await expect(vendorPanel(page).locator('[data-tab=board]')).toHaveAttribute('aria-selected', 'true');
    await press(V, page.locator('[data-profile-cta]'));
    await expect(vendorPanel(page).locator('[data-tab=profile]')).toHaveAttribute('aria-selected', 'true');
    await expect(vendorPanel(page).locator('[data-heading]')).toHaveText('פתיחת פרופיל דוכן');
  });

  test('"my fairs" without a profile offers to open one', async () => {
    const { page } = V;
    await vendorTab(V, 'myfairs');
    await expect(vendorPanel(page)).toContainText('עוד אין לך פרופיל דוכן');
    await press(V, vendorPanel(page).locator('[data-panel=myfairs] [data-tab-go=profile]'));
    await expect(vendorPanel(page).locator('[data-tab=profile]')).toHaveAttribute('aria-selected', 'true');
  });

  test('applying without a profile sends you to the profile', async () => {
    const { page } = V;
    await open(page);
    await vendorTab(V, 'board');
    const card = vendorPanel(page).locator('.stall', { hasText: fair.a });
    await press(V, card.locator('[data-apply]'));
    await expect(toast(page)).toContainText('קודם פותחים פרופיל דוכן');
    await expect(vendorPanel(page).locator('[data-tab=profile]')).toHaveAttribute('aria-selected', 'true');
    await expect(specForm(page)).toBeHidden();
  });

  test('the producer sees "your fair" on their own fair in the board', async () => {
    await vendorTab(P, 'board');
    await expect(vendorPanel(P.page).locator('.stall', { hasText: fair.a })).toContainText('היריד שלך');
    await expect(vendorPanel(P.page).locator('.stall', { hasText: fair.a }).locator('[data-apply]')).toHaveCount(0);
    await asRole(P, 'producer');
  });
});

/* ================================================================ 3.5 Profile form */

test.describe('3.5 profile', () => {
  test('empty save lists what is missing', async () => {
    const { page } = V;
    await vendorTab(V, 'profile');
    const form = vendorPanel(page).locator('[data-panel=profile] form');
    await press(V, form.locator('[data-submit]'));
    const err = form.locator('[data-error]');
    await expect(err).toBeVisible();
    for (const t of ['שם העסק', 'קטגוריה', 'תיאור הדוכן', 'טווח מחירים', 'לפחות תמונה אחת']) await expect(err).toContainText(t);
  });

  test('price max below min is refused', async () => {
    const form = vendorPanel(V.page).locator('[data-panel=profile] form');
    await form.locator('#v-pmin').fill('100');
    await form.locator('#v-pmax').fill('50');
    await press(V, form.locator('[data-submit]'));
    await expect(form.locator('[data-error]')).toContainText('מחיר מקסימום לא קטן מהמינימום');
  });

  test('at most three categories; the rest grey out', async () => {
    const form = vendorPanel(V.page).locator('[data-panel=profile] form');
    const boxes = form.locator('input[name=cats]');
    for (const i of [0, 1, 2]) await press(V, form.locator('[data-cats] label').nth(i));
    await expect(boxes.nth(3)).toBeDisabled();
    await press(V, form.locator('[data-cats] label').nth(2));
    await expect(boxes.nth(3)).toBeEnabled();
  });

  test('power reveals the detail field; unticking hides it', async () => {
    const form = vendorPanel(V.page).locator('[data-panel=profile] form');
    await expect(form.locator('[data-power-note]')).toBeHidden();
    await press(V, form.locator('#v-power'));
    await expect(form.locator('[data-power-note]')).toBeVisible();
    await press(V, form.locator('#v-power'));
    await expect(form.locator('[data-power-note]')).toBeHidden();
  });

  test('photos: add several, over the limit, remove, set cover', async () => {
    const { page } = V;
    const form = vendorPanel(page).locator('[data-panel=profile] form');
    const count = form.locator('[data-photo-count]');
    await form.locator('#v-photos').setInputFiles(NINE_PHOTOS);
    await expect(count).toHaveText('8 / 8', { timeout: 20_000 });
    await expect(toast(page)).toContainText('אפשר עד 8 תמונות');
    await press(V, form.locator('[data-remove="0"]'));
    await expect(count).toHaveText('7 / 8');
    for (let i = 0; i < 4; i++) await press(V, form.locator('[data-remove="0"]'));
    await expect(count).toHaveText('3 / 8');
    const second = await form.locator('[data-photo-slots] img').nth(2).getAttribute('src');
    await press(V, form.locator('[data-cover="2"]'));
    expect(await form.locator('[data-photo-slots] img').first().getAttribute('src')).toBe(second);
  });

  test('save a full profile', async () => {
    const { page } = V;
    const form = vendorPanel(page).locator('[data-panel=profile] form');
    await form.locator('#v-name').fill(stall);
    await form.locator('#v-city').fill('באר שבע');
    await expect(form.locator('[data-region-hint]')).toContainText('הדרום');
    await form.locator('#v-pmin').fill('25');
    await form.locator('#v-pmax').fill('180');
    await form.locator('#v-phone').fill('050-2222222');
    await form.locator('#v-insta').fill('@e2e.stall');
    await form.locator('#v-cat-other').fill('צעצועים');
    await form.locator('#v-desc').fill('דוכן של בדיקות');
    await form.locator('#v-size-unit').selectOption('cm');
    await form.locator('#v-size-w').fill('150');
    await form.locator('#v-size-d').fill('60');
    await form.locator('#v-table').fill('שולחן מתקפל');
    await press(V, form.locator('#v-power'));
    await form.locator('#v-power-note').fill('שקע אחד');
    await form.locator('#v-fitting').selectOption('yes');
    await press(V, form.locator('input[name=days][value=tue]').locator('..'));
    await press(V, form.locator('#v-evenings'));
    await press(V, form.locator('[data-submit]'));
    await expect(toast(page)).toContainText(`"${stall}" פורסם`, { timeout: 30_000 });
    await expect(form.locator('[data-heading]')).toHaveText('הפרופיל של הדוכן');
    await expect(form.locator('[data-submit]')).toHaveText('שמירת השינויים');
    await expect(page.locator('[data-profile-cta]')).toBeHidden();
  });

  test('the new stall shows in the catalog with its details, marked as yours for its owner', async () => {
    await producerTab(V, 'catalog');
    const mine = producerPanel(V.page).locator('.stall', { hasText: stall });
    await expect(mine).toContainText('הדוכן שלך');
    await expect(mine.locator('[data-invite]')).toHaveCount(0);

    await open(P.page);
    await producerTab(P, 'catalog');
    await producerPanel(P.page).locator('#filter-query').fill(tag);
    const card = producerPanel(P.page).locator('.stall', { hasText: stall });
    await expect(card).toBeVisible();
    for (const t of ['באר שבע', 'הדרום', '25–180 ₪', 'שקע אחד', 'צעצועים', 'תא מדידה', 'שולחן מתקפל', '@e2e.stall']) await expect(card).toContainText(t);
    await expect(card).toContainText('150×60');
    await expect(card.locator('[data-idx]')).toHaveCount(3); // cover + 2 thumbs
    const insta = card.locator('a[href*="instagram.com"]');
    await expect(insta).toHaveAttribute('href', 'https://instagram.com/e2e.stall');
    await expect(insta).toHaveAttribute('target', '_blank');
  });

  test('editing keeps every field and saves changes', async () => {
    const { page } = V;
    await vendorTab(V, 'profile');
    const form = vendorPanel(page).locator('[data-panel=profile] form');
    await expect(form.locator('#v-name')).toHaveValue(stall);
    await expect(form.locator('#v-city')).toHaveValue('באר שבע');
    await expect(form.locator('#v-pmax')).toHaveValue('180');
    await expect(form.locator('#v-size-unit')).toHaveValue('cm');
    await expect(form.locator('#v-size-w')).toHaveValue('150');
    await expect(form.locator('#v-power')).toBeChecked();
    await expect(form.locator('#v-power-note')).toHaveValue('שקע אחד');
    await expect(form.locator('#v-fitting')).toHaveValue('yes');
    await expect(form.locator('#v-evenings')).toBeChecked();
    await expect(form.locator('input[name=days][value=tue]')).toBeChecked();
    await expect(form.locator('[data-photo-count]')).toHaveText('3 / 8');
    expect(await storedPhotos(V)).toBe(3);
    await press(V, form.locator('[data-remove="2"]'));
    await expect(form.locator('[data-photo-count]')).toHaveText('2 / 8');
    await form.locator('#v-size-unit').selectOption('m');
    await form.locator('#v-size-w').fill('2');
    await form.locator('#v-size-d').fill('1');
    await form.locator('#v-fitting').selectOption('');
    await press(V, form.locator('[data-submit]'));
    await expect(toast(page)).toContainText('הפרופיל עודכן', { timeout: 30_000 });
    await producerTab(V, 'catalog');
    const card = producerPanel(page).locator('.stall', { hasText: stall });
    await expect(card).toContainText("2×1 מ'");
    await expect(card).not.toContainText('תא מדידה');
    await expect(card.locator('[data-idx]')).toHaveCount(2);
    // the removed photo is deleted from Storage too
    expect(await storedPhotos(V)).toBe(2);
  });
});

/* ================================================================ 3.3 Board filters */

test.describe('3.3 fair board', () => {
  test('day, search, region and category filters', async () => {
    const { page } = V;
    await vendorTab(V, 'board');
    const panel = vendorPanel(page);
    const cards = panel.locator('[data-grid] .stall');
    const results = panel.locator('[data-results]');
    await expect(results).toContainText('ירידים קרובים');

    // fair A runs two days: it shows on both
    for (const d of [dayKey(isoIn(20)), dayKey(isoIn(21))]) {
      await press(V, panel.locator(`[data-day=${d}]`));
      await expect(cards.filter({ hasText: fair.a })).toHaveCount(1);
    }
    const other = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'].find((d) => d !== dayKey(isoIn(20)) && d !== dayKey(isoIn(21)))!;
    await press(V, panel.locator(`[data-day=${other}]`));
    await expect(cards.filter({ hasText: fair.a })).toHaveCount(0);
    await press(V, panel.locator('[data-day=all]'));

    await panel.locator('#ff-query').fill(tag);
    await expect(cards).toHaveCount(3);
    await expect(results).toContainText('מוצגים 3 מתוך');
    await panel.locator('#ff-region').selectOption('השרון');
    await expect(cards).toHaveCount(1);
    await panel.locator('#ff-region').selectOption('all');
    // fair A wants jewellery/ceramics; B and C want any category
    await panel.locator('#ff-cat').selectOption('אוכל וקינוחים');
    await expect(cards).toHaveCount(2);
    await panel.locator('#ff-cat').selectOption('תכשיטים');
    await expect(cards).toHaveCount(3);

    await press(V, panel.locator('[data-clear]'));
    await expect(panel.locator('#ff-query')).toHaveValue('');
    await expect(panel.locator('#ff-cat')).toHaveValue('all');

    await panel.locator('#ff-query').fill('אין-כזה-יריד');
    await expect(panel.locator('[data-empty]')).toBeVisible();
    await press(V, panel.locator('[data-clear-empty]'));
    await expect(panel.locator('[data-empty]')).toBeHidden();
  });

  test('fair card shows the day range, region, price note and categories', async () => {
    const card = vendorPanel(V.page).locator('.stall', { hasText: fair.a });
    for (const t of ['השרון', 'כולל שולחן', 'תכשיטים', 'בכל יום', 'נשארו 10 מקומות']) await expect(card).toContainText(t);
    await expect(card.locator('img')).toBeVisible();
  });
});

/* ================================================================ 5 + 7. Apply, approve, pay, cancel (fair A) */

test.describe('7. apply → approve → pay → cancel', () => {
  test('apply: size is checked, note is sent, then "to details"', async () => {
    const { page } = V;
    const card = vendorPanel(page).locator('.stall', { hasText: fair.a });
    await press(V, card.locator('[data-apply]'));
    const form = specForm(page);
    await expect(form).toBeVisible();
    await expect(form.locator('#spec-title')).toHaveText(`הגשת מועמדות ל"${fair.a}"`);
    await expect(form.locator('#spec-w')).toHaveValue('2');
    await expect(form.locator('#spec-power')).toBeChecked();
    await expect(form.locator('#spec-note')).toBeVisible();
    await expectNoSidewaysScroll(page);
    await form.locator('#spec-unit').selectOption('cm');
    await form.locator('#spec-w').fill('10');
    await press(V, form.locator('[data-submit]'));
    await expect(form.locator('[data-error]')).toContainText('בין 20');
    await form.locator('#spec-w').fill('180');
    await form.locator('#spec-d').fill('80');
    await form.locator('#spec-note').fill('אפשר ליד הכניסה?');
    await press(V, form.locator('[data-submit]'));
    await expect(form).toBeHidden();
    await expect(toast(page)).toContainText('הבקשה נשלחה');
    await expect(card).toContainText('ממתין לאישור');
    await press(V, card.locator('[data-tab-go=myfairs]'));
    const row = vendorPanel(page).locator('section', { hasText: 'ממתין לאישור המפיק' }).locator('li', { hasText: fair.a });
    await expect(row).toContainText('ממתין לאישור');
    await expect(row).toContainText('הגשתי מועמדות');
    await expect(row).toContainText('180×80');
    await expect(row).toContainText('אפשר ליד הכניסה?');
    await expect(row).toContainText('יופיעו אחרי האישור');
  });

  test('withdraw the request, then apply again', async () => {
    const { page } = V;
    const row = vendorPanel(page).locator('[data-panel=myfairs] li', { hasText: fair.a });
    await press(V, row.locator('[data-act=withdraw]'));
    await expect(toast(page)).toContainText('הבקשה בוטלה');
    await expect(row).toHaveCount(0);
    await vendorTab(V, 'board');
    await vendorPanel(page).locator('#ff-query').fill(tag);
    await press(V, vendorPanel(page).locator('.stall', { hasText: fair.a }).locator('[data-apply]'));
    await specForm(page).locator('#spec-note').fill('אפשר ליד הכניסה?');
    await press(V, specForm(page).locator('[data-submit]'));
    await expect(toast(page)).toContainText('הבקשה נשלחה');
  });

  test('producer sees the request with the note and a badge, and approves it', async () => {
    const { page } = P;
    await open(page);
    await producerTab(P, 'fairs');
    const tab = producerPanel(page).locator('[data-tab=fairs] [data-badge]');
    await expect(tab).toHaveText('1');
    await press(P, producerPanel(page).locator('[data-fair]', { hasText: fair.a }));
    const waiting = producerPanel(page).locator('section', { hasText: 'מחכים לאישורך' });
    const row = waiting.locator('li', { hasText: stall });
    await expect(row).toContainText('אפשר ליד הכניסה?');
    await expect(row).toContainText('בקשה חדשה');
    await expect(page.locator('[data-ticket]')).toContainText('1 מחכים לך');
    // photo in the row opens the gallery
    await press(P, row.locator('[data-photo]'));
    await expect(gallery(page)).toBeVisible();
    await press(P, gallery(page).locator('[data-close]'));
    await press(P, row.locator('[data-act=approve]'));
    await expect(toast(page)).toContainText('אושר/ה ליריד');
    const approved = producerPanel(page).locator('section', { hasText: 'מאושרים' }).locator('li', { hasText: stall });
    await expect(approved).toContainText('טרם שולם');
    await expect(approved.locator('a[href*="wa.me"]')).toHaveAttribute('href', /972502222222/);
    await expect(tab).toBeHidden();
  });

  test('approved stall: WhatsApp in the catalog, copy numbers, group message', async () => {
    const { page } = P;
    const copy = producerPanel(page).locator('[data-copy^="+"]');
    await expect(copy).toBeEnabled();
    await press(P, copy);
    await expect(toast(page)).toContainText(P.clipboard ? 'הועתק' : /הועתק|ההעתקה נכשלה/);
    if (P.clipboard) expect(await page.evaluate(() => navigator.clipboard.readText())).toContain('+972502222222');
    const msg = producerPanel(page).locator('a', { hasText: 'הודעת פתיחה' });
    const href = decodeURIComponent((await msg.getAttribute('href'))!);
    expect(href).toContain(fair.a);
    expect(href).toContain(stall);
    expect(href).toContain('https://example.com/pay');
    await producerTab(P, 'catalog');
    await producerPanel(page).locator('#filter-query').fill(tag);
    const card = producerPanel(page).locator('.stall', { hasText: stall });
    await expect(card).toContainText('מאושר');
    await expect(card.locator('a[href*="wa.me"]')).toBeVisible();
  });

  test('payment link: invalid refused, valid saved, copy', async () => {
    const { page } = P;
    await producerTab(P, 'fairs');
    const link = producerPanel(page).locator('#pay-link');
    await link.fill('ftp://bad');
    await press(P, producerPanel(page).locator('[data-pay-form] [type=submit]'));
    await expect(toast(page)).toContainText('https://');
    await link.fill('https://example.com/pay2');
    await press(P, producerPanel(page).locator('[data-pay-form] [type=submit]'));
    await expect(toast(page)).toContainText('קישור התשלום נשמר');
    await press(P, producerPanel(page).locator('[data-pay-form] [data-copy]'));
    if (P.clipboard) expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('https://example.com/pay2');
  });

  test('stall owner sees approval, contact, payment link and WhatsApp to the producer', async () => {
    const { page } = V;
    await open(page);
    await vendorTab(V, 'myfairs');
    const row = vendorPanel(page).locator('section', { hasText: 'אושרתי' }).locator('li', { hasText: fair.a });
    await expect(row).toContainText('מאושר');
    await expect(row).toContainText('טרם שולם');
    await expect(row).toContainText('+972501111111');
    await expect(row.locator('a', { hasText: 'לתשלום על הדוכן' })).toHaveAttribute('href', 'https://example.com/pay2');
    await expect(row.locator('a', { hasText: 'למפיק/ה' })).toHaveAttribute('href', /wa\.me\/972501111111/);
  });

  test('producer marks paid and unpaid; paid hides the payment button for the stall', async () => {
    await open(P.page);
    await producerTab(P, 'fairs');
    await press(P, producerPanel(P.page).locator('[data-fair]', { hasText: fair.a }));
    const row = producerPanel(P.page).locator('li', { hasText: stall });
    await press(P, row.locator('[data-act=pay]'));
    await expect(toast(P.page)).toContainText('סומן/ה כשילם/ה');
    await expect(row).toContainText('שולם');
    await expect(producerPanel(P.page).locator('.bg-primary').first()).toContainText('1/1');
    await open(V.page);
    await vendorTab(V, 'myfairs');
    const vrow = vendorPanel(V.page).locator('li', { hasText: fair.a });
    await expect(vrow).toContainText('שולם');
    await expect(vrow.locator('a', { hasText: 'לתשלום על הדוכן' })).toHaveCount(0);
    await press(P, row.locator('[data-act=unpay]'));
    await expect(row).toContainText('טרם שולם');
  });

  test('stall owner changes size and note; the producer sees it', async () => {
    const { page } = V;
    const row = vendorPanel(page).locator('li', { hasText: fair.a });
    await press(V, row.locator('[data-act=spec]'));
    const form = specForm(page);
    await expect(form.locator('#spec-title')).toHaveText('הדוכן שלי ביריד');
    await expect(form.locator('#spec-note')).toHaveValue('אפשר ליד הכניסה?');
    await form.locator('#spec-unit').selectOption('m');
    await form.locator('#spec-w').fill('3');
    await form.locator('#spec-d').fill('2');
    await form.locator('#spec-note').fill('מגיעה עם גזיבו');
    await press(V, form.locator('[data-submit]'));
    await expect(toast(page)).toContainText('גודל הדוכן עודכן');
    await expect(row).toContainText("3×2 מ'");
    await open(P.page);
    await producerTab(P, 'fairs');
    await press(P, producerPanel(P.page).locator('[data-fair]', { hasText: fair.a }));
    const prow = producerPanel(P.page).locator('li', { hasText: stall });
    await expect(prow).toContainText("3×2 מ'");
    await expect(prow).toContainText('מגיעה עם גזיבו');
  });

  test('stall owner cancels participation (asked first); the producer sees it as cancelled', async () => {
    const { page } = V;
    const row = vendorPanel(page).locator('li', { hasText: fair.a });
    page.once('dialog', (d) => d.dismiss());
    await press(V, row.locator('[data-act=cancel]'));
    await expect(row).toContainText('מאושר');
    page.once('dialog', (d) => d.accept());
    await press(V, row.locator('[data-act=cancel]'));
    await expect(toast(page)).toContainText('ההשתתפות בוטלה');
    const history = vendorPanel(page).locator('section', { hasText: 'היסטוריה' });
    await expect(history.locator('li', { hasText: fair.a })).toContainText('בוטל');
    await expect(history.locator('li', { hasText: fair.a }).locator('[data-act]')).toHaveCount(0);
    await open(P.page);
    await producerTab(P, 'fairs');
    await press(P, producerPanel(P.page).locator('[data-fair]', { hasText: fair.a }));
    await expect(producerPanel(P.page).locator('section', { hasText: 'נדחו או בוטלו' })).toContainText(stall);
  });
});

/* ================================================================ 7. Invite → accept (fair B, one spot) → full */

test.describe('7. invite → accept → fair full', () => {
  test('producer invites from the catalog, choosing the fair from the list', async () => {
    const { page } = P;
    await producerTab(P, 'catalog');
    const select = producerPanel(page).locator('[data-fair-select]');
    await expect(select.locator('option')).toHaveCount(3);
    await select.selectOption({ label: fair.b });
    await producerPanel(page).locator('#filter-query').fill(tag);
    const card = producerPanel(page).locator('.stall', { hasText: stall });
    await press(P, card.locator('[data-invite]'));
    await expect(toast(page)).toContainText(`הזמנה נשלחה אל "${stall}" ליריד "${fair.b}"`);
    await expect(card).toContainText('הזמנה נשלחה');
    await producerTab(P, 'fairs');
    await expect(producerPanel(page).locator('section', { hasText: 'הזמנות שנשלחו' })).toContainText(stall);
  });

  test('stall owner sees the invite with a badge and accepts it with a size', async () => {
    const { page } = V;
    await open(page);
    await asRole(V, 'vendor');
    await expect(vendorPanel(page).locator('[data-tab=myfairs] [data-badge]')).toHaveText('1');
    await vendorTab(V, 'myfairs');
    const row = vendorPanel(page).locator('section', { hasText: 'הזמנות חדשות' }).locator('li', { hasText: fair.b });
    await expect(row).toContainText('הוזמנתי ע"י המפיק/ה');
    await press(V, row.locator('[data-act=accept]'));
    await expect(specForm(page).locator('#spec-title')).toHaveText(`השתתפות ב"${fair.b}"`);
    await specForm(page).locator('#spec-note').fill('תודה!');
    await press(V, specForm(page).locator('[data-submit]'));
    await expect(toast(page)).toContainText(`אישרת השתתפות ב"${fair.b}"`);
    await expect(vendorPanel(page).locator('section', { hasText: 'אושרתי' })).toContainText(fair.b);
    await expect(vendorPanel(page).locator('[data-tab=myfairs] [data-badge]')).toBeHidden();
  });

  test('a fair with every spot taken cannot be applied to', async () => {
    const { page } = N;
    await open(page);
    await vendorTab(N, 'board');
    await vendorPanel(page).locator('#ff-query').fill(tag);
    const card = vendorPanel(page).locator('.stall', { hasText: fair.b });
    await expect(card).toContainText('כל המקומות תפוסים');
    await expect(card.locator('[data-apply]')).toHaveCount(0);
  });
});

/* ================================================================ 7. Invite → withdraw → apply → decline (fair C), then delete */

test.describe('7. withdraw invite, decline, delete fair', () => {
  test('producer cancels an invite it sent', async () => {
    const { page } = P;
    await open(page);
    await producerTab(P, 'catalog');
    await producerPanel(page).locator('[data-fair-select]').selectOption({ label: fair.c });
    await producerPanel(page).locator('#filter-query').fill(tag);
    await press(P, producerPanel(page).locator('.stall', { hasText: stall }).locator('[data-invite]'));
    await expect(toast(page)).toContainText('הזמנה נשלחה');
    await producerTab(P, 'fairs');
    await press(P, producerPanel(page).locator('[data-fair]', { hasText: fair.c }));
    await press(P, producerPanel(page).locator('li', { hasText: stall }).locator('[data-act=withdraw]'));
    await expect(toast(page)).toContainText('בוטלה');
    await expect(producerPanel(page)).toContainText('עוד אין דוכנים ביריד');
    await press(P, producerPanel(page).locator('[data-catalog]'));
    await expect(producerPanel(page).locator('[data-tab=catalog]')).toHaveAttribute('aria-selected', 'true');
  });

  test('stall owner turns down an invite ("not for me")', async () => {
    await producerPanel(P.page).locator('#filter-query').fill(tag);
    await press(P, producerPanel(P.page).locator('.stall', { hasText: stall }).locator('[data-invite]'));
    await expect(toast(P.page)).toContainText('הזמנה נשלחה');
    const { page } = V;
    await open(page);
    await vendorTab(V, 'myfairs');
    await press(V, vendorPanel(page).locator('li', { hasText: fair.c }).locator('[data-act=decline]'));
    await expect(toast(page)).toContainText('ההזמנה נדחתה');
    await expect(vendorPanel(page).locator('section', { hasText: 'היסטוריה' })).toContainText(fair.c);
  });

  test('producer declines a request', async () => {
    // a fresh request: N opens a profile quickly and applies to fair C
    const { page } = N;
    await vendorTab(N, 'profile');
    const form = vendorPanel(page).locator('[data-panel=profile] form');
    await form.locator('#v-name').fill(`${tag} דוכן שני`);
    await form.locator('#v-city').fill('חולון');
    await form.locator('#v-pmin').fill('10');
    await form.locator('#v-pmax').fill('10');
    await press(N, form.locator('[data-cats] label').first());
    await form.locator('#v-desc').fill('בדיקה');
    await form.locator('#v-size-w').fill('1');
    await form.locator('#v-size-d').fill('1');
    await form.locator('#v-photos').setInputFiles(PHOTOS[0]!);
    await expect(form.locator('[data-photo-count]')).toHaveText('1 / 8');
    await press(N, form.locator('[data-submit]'));
    await expect(toast(page)).toContainText('פורסם', { timeout: 30_000 });
    await vendorTab(N, 'board');
    await vendorPanel(page).locator('#ff-query').fill(tag);
    await press(N, vendorPanel(page).locator('.stall', { hasText: fair.c }).locator('[data-apply]'));
    await press(N, specForm(page).locator('[data-submit]'));
    await expect(toast(page)).toContainText('הבקשה נשלחה');
    await open(P.page);
    await producerTab(P, 'fairs');
    await press(P, producerPanel(P.page).locator('[data-fair]', { hasText: fair.c }));
    const row = producerPanel(P.page).locator('li', { hasText: `${tag} דוכן שני` });
    await press(P, row.locator('[data-act=decline]'));
    await expect(toast(P.page)).toContainText('נדחתה');
    await expect(producerPanel(P.page).locator('section', { hasText: 'נדחו או בוטלו' })).toContainText(`${tag} דוכן שני`);
    await open(page);
    await vendorTab(N, 'myfairs');
    await expect(vendorPanel(page).locator('li', { hasText: fair.c })).toContainText('נדחה');
  });

  test('delete a fair: cancelling the question keeps it, confirming deletes it everywhere', async () => {
    const { page } = P;
    await press(P, producerPanel(page).locator('[data-edit]'));
    const form = fairForm(page);
    await expect(form.locator('#fair-name')).toHaveValue(fair.c);
    let question = '';
    page.once('dialog', (d) => {
      question = d.message();
      void d.dismiss();
    });
    await press(P, form.locator('[data-delete]'));
    expect(question).toContain('יימחקו');
    await expect(form).toBeVisible();
    const before = await storedPhotos(P);
    page.once('dialog', (d) => d.accept());
    await press(P, form.locator('[data-delete]'));
    await expect(form).toBeHidden();
    // its cover photo is deleted from Storage too
    expect(await storedPhotos(P)).toBe(before - 1);
    await expect(toast(page)).toContainText('היריד נמחק');
    await expect(producerPanel(page).locator('[data-fair]', { hasText: fair.c })).toHaveCount(0);
    await open(V.page);
    await vendorTab(V, 'board');
    await vendorPanel(V.page).locator('#ff-query').fill(tag);
    await expect(vendorPanel(V.page).locator('.stall', { hasText: fair.c })).toHaveCount(0);
  });
});

/* ================================================================ Page errors */

test('no uncaught errors on any page', () => {
  expect(pageErrors).toEqual([]);
});
