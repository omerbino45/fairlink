import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import { expect, type Browser, type BrowserContext, type Locator, type Page, type TestInfo } from '@playwright/test';

/** Runs SQL on the Supabase project through scripts/sql.mjs (needs SUPABASE_ACCESS_TOKEN in .env.local). */
export function sql(query: string): string {
  return execFileSync('node', ['scripts/sql.mjs', '-e', query], { encoding: 'utf8' });
}

export const PHOTOS = ['public/photos/v1-1.jpg', 'public/photos/v1-2.jpg', 'public/photos/v1-3.jpg'];
export const NINE_PHOTOS = [
  'public/photos/v1-1.jpg',
  'public/photos/v1-2.jpg',
  'public/photos/v1-3.jpg',
  'public/photos/v10-1.jpg',
  'public/photos/v10-2.jpg',
  'public/photos/v10-3.jpg',
  'public/photos/v11-1.jpg',
  'public/photos/v11-2.jpg',
  'public/photos/v11-3.jpg',
];

/** Uncaught errors from any test page; the suite fails at the end if there are any. */
export const pageErrors: string[] = [];

/** One visitor of the site: their own browser context, so their own anonymous user. */
export interface User {
  context: BrowserContext;
  page: Page;
  touch: boolean;
  /** Tests may read the clipboard (Chromium only) */
  clipboard: boolean;
}

/**
 * A visitor with their own anonymous user. The user's session is kept in e2e/.auth between runs
 * (Supabase allows only ~30 new anonymous users an hour per network), and cleanupUser() empties
 * their data at the end, so every run still starts from nothing.
 */
export async function newUser(browser: Browser, info: TestInfo, name: string): Promise<User> {
  const state = `e2e/.auth/${info.project.name}-${name}.json`;
  const context = await browser.newContext({
    ...info.project.use,
    ...(browser.browserType().name() === 'chromium' ? { permissions: ['clipboard-read', 'clipboard-write'] } : {}),
    ...(existsSync(state) ? { storageState: state } : {}),
  });
  const page = await context.newPage();
  page.on('pageerror', (err) => pageErrors.push(err.message));
  await open(page);
  mkdirSync('e2e/.auth', { recursive: true });
  await context.storageState({ path: state });
  return { context, page, touch: !!info.project.use.hasTouch, clipboard: browser.browserType().name() === 'chromium' };
}

/** Loads the site and waits for the data. */
export async function open(page: Page): Promise<void> {
  await page.goto('/');
  await expect(page.getByText('טוענים ירידים ודוכנים')).toBeHidden({ timeout: 20_000 });
  await expect(page.locator('#producer-panel .stall').first()).toBeAttached({ timeout: 20_000 });
}

let inFront: Page | null = null;
/** Brings the user's tab to the front: WebKit slows down tabs in the background. */
async function front(u: User): Promise<void> {
  if (inFront === u.page) return;
  await u.page.bringToFront();
  inFront = u.page;
}

/** Taps on a phone, clicks on a desktop. */
export async function press(u: User, target: Locator): Promise<void> {
  await front(u);
  if (u.touch) await target.tap();
  else await target.click();
}

export const toast = (page: Page) => page.locator('[role=status]');
export const fairForm = (page: Page) => page.locator('form[aria-labelledby=fair-title]');
export const specForm = (page: Page) => page.locator('form[aria-labelledby=spec-title]');
export const gallery = (page: Page) => page.locator('[aria-labelledby=gallery-title]');
export const producerPanel = (page: Page) => page.locator('#producer-panel');
export const vendorPanel = (page: Page) => page.locator('#vendor-panel');

export async function asRole(u: User, role: 'producer' | 'vendor'): Promise<void> {
  await press(u, u.page.locator(`header [data-role=${role}]`));
  await expect(u.page.locator(role === 'producer' ? '#producer-panel' : '#vendor-panel')).toBeVisible();
}

export async function producerTab(u: User, tab: 'catalog' | 'fairs'): Promise<void> {
  await asRole(u, 'producer');
  await press(u, producerPanel(u.page).locator(`[data-tab=${tab}]`));
  await expect(producerPanel(u.page).locator(`[data-tab=${tab}]`)).toHaveAttribute('aria-selected', 'true');
}

export async function vendorTab(u: User, tab: 'board' | 'myfairs' | 'profile'): Promise<void> {
  await asRole(u, 'vendor');
  await press(u, vendorPanel(u.page).locator(`[data-tab=${tab}]`));
  await expect(vendorPanel(u.page).locator(`[data-tab=${tab}]`)).toHaveAttribute('aria-selected', 'true');
}

/** Upcoming date as yyyy-mm-dd, `days` from today. */
export function isoIn(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Hebrew day key of a yyyy-mm-dd date. */
export function dayKey(iso: string): string {
  return ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${iso}T12:00:00`).getDay()]!;
}

export interface FairInput {
  title: string;
  city?: string;
  address?: string;
  date?: string;
  endDate?: string;
  start?: string;
  end?: string;
  stalls?: string;
  price?: string;
  priceNote?: string;
  categories?: string[];
  description?: string;
  phone?: string;
  pay?: string;
  cover?: string;
}

/** Fills the open fair form. */
export async function fillFair(u: User, f: FairInput): Promise<void> {
  const form = fairForm(u.page);
  await form.locator('#fair-name').fill(f.title);
  if (f.cover) await form.locator('#fair-cover').setInputFiles(f.cover);
  if (f.city !== undefined) await form.locator('#fair-city').fill(f.city);
  if (f.address !== undefined) await form.locator('#fair-address').fill(f.address);
  if (f.date) await form.locator('#fair-date').fill(f.date);
  if (f.endDate) {
    if (!(await form.locator('#fair-multi').isChecked())) await press(u, form.locator('#fair-multi'));
    await form.locator('#fair-date-end').fill(f.endDate);
  }
  if (f.start) await form.locator('#fair-start').fill(f.start);
  if (f.end) await form.locator('#fair-end').fill(f.end);
  if (f.stalls !== undefined) await form.locator('#fair-stalls').fill(f.stalls);
  if (f.price !== undefined) await form.locator('#fair-price').fill(f.price);
  if (f.priceNote !== undefined) await form.locator('#fair-price-note').fill(f.priceNote);
  for (const c of f.categories ?? []) await press(u, form.locator('[data-cats] label', { hasText: c }));
  if (f.description !== undefined) await form.locator('#fair-desc').fill(f.description);
  if (f.phone !== undefined) await form.locator('#fair-phone').fill(f.phone);
  if (f.pay !== undefined) await form.locator('#fair-pay').fill(f.pay);
}

/** Opens a new-fair form from the header, fills it and saves; returns when the dashboard shows it. */
export async function createFair(u: User, f: FairInput): Promise<void> {
  await press(u, u.page.locator('header [data-open-fair]'));
  await expect(fairForm(u.page)).toBeVisible();
  await fillFair(u, f);
  await press(u, fairForm(u.page).locator('[data-submit]'));
  await expect(fairForm(u.page)).toBeHidden({ timeout: 20_000 });
  await expect(producerPanel(u.page).locator('h2', { hasText: f.title })).toBeVisible();
}

/** The open dialog cannot move sideways: nothing sticks out, and sideways scrolling is switched off. */
export async function expectNoSidewaysScroll(page: Page): Promise<void> {
  const r = await page.evaluate(() => {
    const ov = document.querySelector<HTMLElement>('.overlay:not([hidden])')!;
    const boxes = [ov, ...ov.querySelectorAll<HTMLElement>('[data-sheet]')];
    return boxes.map((el) => {
      el.scrollLeft = 200;
      const moved = el.scrollLeft;
      el.scrollLeft = -200;
      const movedBack = el.scrollLeft;
      el.scrollLeft = 0;
      const cs = getComputedStyle(el);
      return { wider: el.scrollWidth - el.clientWidth, moved, movedBack, overflowX: cs.overflowX, touch: cs.touchAction };
    });
  });
  for (const b of r) {
    expect(b.wider).toBeLessThanOrEqual(0);
    expect(b.moved).toBe(0);
    expect(b.movedBack).toBe(0);
    expect(b.overflowX).toBe('hidden');
    expect(b.touch).toBe('pan-y');
  }
}

/** How many files the user has in Storage. */
export async function storedPhotos(u: User): Promise<number> {
  return u.page.evaluate(async () => {
    const m = await import('/src/lib/supabase.ts');
    const uid = (await m.supabase.auth.getUser()).data.user!.id;
    const { data, error } = await m.supabase.storage.from(m.PHOTO_BUCKET).list(uid, { limit: 100 });
    if (error) throw error;
    return data.length;
  });
}

/** Deletes everything a test user made: photos in Storage (as that user), then their rows. The user itself stays for the next run. */
export async function emptyUser(u: User): Promise<void> {
  const id = await u.page
    .evaluate(async () => {
      const m = await import('/src/lib/supabase.ts');
      const uid = (await m.supabase.auth.getUser()).data.user?.id;
      if (!uid) return null;
      const { data } = await m.supabase.storage.from(m.PHOTO_BUCKET).list(uid, { limit: 100 });
      if (data?.length) await m.supabase.storage.from(m.PHOTO_BUCKET).remove(data.map((f) => `${uid}/${f.name}`));
      return uid;
    })
    .catch(() => null);
  if (id && /^[0-9a-f-]{36}$/.test(id)) {
    sql(`
      delete from public.participations where business_id in (select id from public.businesses where owner_id = '${id}')
        or fair_id in (select id from public.fairs where organizer_id = '${id}');
      delete from public.fairs where organizer_id = '${id}';
      delete from public.businesses where owner_id = '${id}';`);
  }
  await open(u.page);
}

export async function cleanupUser(u: User | undefined): Promise<void> {
  if (!u) return;
  await emptyUser(u).catch(() => {});
  await u.context.close();
}
