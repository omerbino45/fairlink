import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { expect, type Browser, type BrowserContext, type Locator, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
) as Record<string, string>;
const url = env.VITE_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('End-to-end tests run only against the local Supabase (node scripts/local-env.mjs)');

type Db = SupabaseClient<any, any, any>;
const options = { db: { schema: 'app' }, auth: { persistSession: false } };
export const admin: Db = createClient(url, env.LOCAL_SERVICE_KEY!, options);

export interface Person {
  page: Page;
  db: Db;
  userId: string;
  errors: string[];
}
const made: string[] = [];
const windows: BrowserContext[] = [];

/** People do not press two different buttons within half a second. When a test does, the app takes it for a double tap (src/ui/taps.ts). */
const PACE = 550;
const pressed = new WeakMap<Page, number>();
function pressLikeAPerson(page: Page): void {
  const proto = Object.getPrototypeOf(page.locator('body')) as Locator & { paced?: boolean };
  if (proto.paced) return;
  proto.paced = true;
  for (const way of ['click', 'check', 'uncheck'] as const) {
    const press = proto[way];
    proto[way] = async function (this: Locator, ...args) {
      const on = this.page();
      const early = PACE - (Date.now() - (pressed.get(on) ?? 0));
      if (early > 0) await on.waitForTimeout(early);
      await press.apply(this, args);
      pressed.set(on, Date.now());
    };
  }
}
/** Safari reports a request that was cut off by moving to the next page, and then the app writes down its own error about it */
const CUT_OFF = /TypeError: Load failed/;
const ITS_ERROR = 'Error: משהו השתבש. נסו שוב.';

/** The lists also show stalls of tests that run at the same time, and one of those may delete its account and its pictures meanwhile */
const othersPicture = (address: string): boolean => {
  const owner = /\/stall-photos\/([^/]+)\//.exec(address)?.[1];
  return !!owner && !made.includes(owner);
};

/** A new user in their own browser window, already signed in. Google itself cannot be tested here. */
export async function person(browser: Browser, path = '/'): Promise<Person> {
  const email = `e2e-${crypto.randomUUID()}@example.com`;
  const password = 'local-test-only';
  const { data, error } = await admin.auth.admin.createUser({ email, password, email_confirm: true });
  if (error) throw error;
  made.push(data.user.id);
  const db: Db = createClient(url, env.VITE_SUPABASE_PUBLISHABLE_KEY!, options);
  const signed = await db.auth.signInWithPassword({ email, password });
  if (signed.error) throw signed.error;
  const context = await browser.newContext();
  windows.push(context);
  const page = await context.newPage();
  pressLikeAPerson(page);
  await page.addInitScript(
    ([key, value]) => {
      if (!sessionStorage.getItem('signed')) localStorage.setItem(key!, value!);
      sessionStorage.setItem('signed', '1');
    },
    [`sb-${new URL(url).hostname.split('.')[0]}-auth-token`, JSON.stringify(signed.data.session)],
  );
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  let cutOff = 0;
  page.on('console', (m) => {
    if (m.type() !== 'error' || othersPicture(m.location().url)) return;
    if (CUT_OFF.test(m.text())) return void (cutOff += 1);
    if (cutOff && m.text() === ITS_ERROR) return void (cutOff -= 1);
    errors.push(m.text());
  });
  await page.goto(path);
  return { page, db, userId: data.user.id, errors };
}

export async function cleanUp(): Promise<void> {
  for (const w of windows.splice(0)) await w.close();
  for (const id of made.splice(0)) await admin.auth.admin.deleteUser(id);
}

export async function becomeStall(p: Person, name: string, { category = 'תכשיטים', regions = ['חיפה והצפון'], phone = '050-1111111' } = {}): Promise<void> {
  await p.page.getByRole('button', { name: 'יש לי דוכן' }).click();
  await fillStall(p.page, name, category, regions, phone);
  await expect(p.page.getByRole('button', { name: 'יאללה, מתחילים' })).toHaveCount(0); // saved: a new address would cut the save off
}
export async function fillStall(page: Page, name: string, category: string, regions: string[], phone: string): Promise<void> {
  await page.getByLabel('שם העסק').fill(name);
  await page.getByText(category, { exact: true }).click();
  for (const r of regions) await page.getByText(r, { exact: true }).click();
  await page.getByLabel('וואטסאפ').fill(phone);
  await page.getByRole('button', { name: 'יאללה, מתחילים' }).click();
}
export const PRODUCER_HOME = 'דוכנים ליריד שלך';
export async function becomeProducer(p: Person, name: string, phone = '052-2222222'): Promise<void> {
  await p.page.getByRole('button', { name: 'אני מפיק/ה ירידים' }).click();
  await p.page.getByLabel('שם ההפקה').fill(name);
  await p.page.getByLabel('וואטסאפ').fill(phone);
  await p.page.getByRole('button', { name: 'יאללה, מתחילים' }).click();
  await expect(p.page.getByRole('heading', { name: PRODUCER_HOME })).toBeVisible();
}

/** Opens the block of sizes on the fair's page and marks these, each with its price. Every size comes with its usual dimensions. */
export async function chooseSizes(page: Page, prices: Record<string, string>): Promise<void> {
  if (!(await page.locator('[data-do=sizes]').count())) await page.getByRole('button', { name: /^גודלי דוכנים/ }).click();
  await page.locator('[data-do=sizes]').click();
  const sheet = page.getByRole('dialog', { name: 'גודלי דוכנים' });
  for (const [size, price] of Object.entries(prices)) {
    await sheet.getByRole('checkbox', { name: size, exact: true }).check();
    await sheet.getByLabel(`מחיר ${size}`, { exact: true }).fill(price);
  }
  await sheet.getByRole('button', { name: 'שמירה' }).click();
  await expect(sheet).toHaveCount(0);
}

export const daysAhead = (days: number): string => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

/** A published fair, written straight to the database as its producer. */
export async function makeFair(p: Person, title: string, over: Record<string, unknown> = {}): Promise<number> {
  const { data: producer } = await p.db.from('producers').select('id').eq('owner_id', p.userId).single();
  const { data: fair, error } = await p.db
    .from('fairs')
    .insert({
      producer_id: producer!.id, title, city: 'חיפה', region: 'חיפה והצפון', start_date: daysAhead(20), start_time: '10:00', end_time: '16:00',
      blocks: [{ id: 'b1', type: 'text', text: 'יריד בדיקה' }, { id: 'b2', type: 'types' }], ...over,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);
  await p.db.from('stall_types').insert([
    { fair_id: fair.id, position: 0, code: 'S', name: 'S', price: 400, sold_out: false, width_cm: 200, depth_cm: 100 },
    { fair_id: fair.id, position: 1, code: 'M', name: 'M', price: 600, sold_out: false, width_cm: 200, depth_cm: 250 },
  ]);
  const opened = await p.db.rpc('set_fair_status', { p_fair: fair.id, p_status: 'open' });
  if (opened.error) throw new Error(opened.error.message);
  return fair.id;
}

/**
 * The page never scrolls sideways, nothing in a fixed bar or a panel is cut by the edge of the screen (that does not make the
 * page scroll), and no field has text under 16px: an iPhone zooms in on such a field and stays zoomed.
 */
export async function expectFits(page: Page): Promise<void> {
  const { extra, cut, small } = await page.evaluate(() => ({
    extra: document.documentElement.scrollWidth - document.documentElement.clientWidth,
    cut: [...document.querySelectorAll<HTMLElement>('.bar *, .tabbar *, [role=dialog] *, .toast')]
      .filter((e) => e.getClientRects().length && !e.closest('.scroll-x, .map-scroll, .sr-only'))
      .filter((e) => e.getBoundingClientRect().left < -1 || e.getBoundingClientRect().right > document.documentElement.clientWidth + 1)
      .map((e) => e.innerText || e.className),
    small: [...document.querySelectorAll<HTMLElement>('input:not([type=checkbox], [type=radio], [type=file]), select, textarea')]
      .filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16)
      .map((e) => e.getAttribute('aria-label') || e.getAttribute('name')),
  }));
  expect(extra, `${page.url()} is wider than the screen`).toBeLessThanOrEqual(0);
  expect(cut, `${page.url()} has something that is cut by the edge of the screen`).toEqual([]);
  expect(small, `${page.url()} has fields that make an iPhone zoom in`).toEqual([]);
}
