/**
 * Checks the database rules with real signed-in users against the local Supabase (npm run test:db).
 * These rules are what protects people's phones and payments, whatever the screens do.
 */
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { CATEGORIES, MAX_CATEGORIES, MAX_VISITORS } from '../../src/data/constants';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const env = Object.fromEntries(
  readFileSync('.env.local', 'utf8')
    .split('\n')
    .filter((l) => l.includes('=') && !l.startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1)]),
) as Record<string, string>;
const url = env.VITE_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error('These tests run only against the local Supabase');

type Db = SupabaseClient<any, 'app', 'app'>;
const client = (key: string): Db =>
  createClient(url, key, { db: { schema: 'app' }, auth: { persistSession: false } }) as unknown as Db;
const admin = client(env.LOCAL_SERVICE_KEY!);
const run = Date.now();
const userIds: string[] = [];

async function person(name: string): Promise<Db> {
  const email = `${name}-${run}@example.com`;
  const { data, error } = await admin.auth.admin.createUser({ email, password: 'local-test-only', email_confirm: true });
  if (error) throw error;
  userIds.push(data.user.id);
  const db = client(env.VITE_SUPABASE_PUBLISHABLE_KEY!);
  const signed = await db.auth.signInWithPassword({ email, password: 'local-test-only' });
  if (signed.error) throw signed.error;
  return db;
}

async function ok<T>(q: PromiseLike<{ data: T; error: { message: string } | null }>): Promise<NonNullable<T>> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return data as NonNullable<T>;
}
const refused = async (q: PromiseLike<{ error: { message: string } | null }>) => (await q).error?.message ?? 'ALLOWED';

async function makeStall(db: Db, name: string): Promise<number> {
  const s = await ok(db.from('stalls').insert({ name, categories: ['תכשיטים'], regions: ['השרון'] }).select().single());
  await ok(db.from('stall_private').insert({ stall_id: s.id, whatsapp: '0501111111' }).select());
  return s.id;
}

let producer: Db, stall: Db, other: Db, rival: Db;
let producerId: number, stallId: number, otherId: number, fairId: number, typeId: number, soldOutId: number;

beforeAll(async () => {
  [producer, stall, other, rival] = await Promise.all([person('producer'), person('stall'), person('other'), person('rival')]);
  producerId = (await ok(producer.from('producers').insert({ name: 'מפיקה' }).select().single())).id;
  await ok(producer.from('producer_private').insert({ producer_id: producerId, whatsapp: '0502222222' }).select());
  await ok(rival.from('producers').insert({ name: 'מתחרה' }).select());
  stallId = await makeStall(stall, 'דוכן א');
  otherId = await makeStall(other, 'דוכן ב');
  const fair = await ok(
    producer.from('fairs').insert({
      producer_id: producerId, title: 'יריד בדיקה', city: 'חיפה', region: 'חיפה והצפון', start_date: '2099-01-09',
      start_time: '10:00', end_time: '16:00', blocks: [{ id: 'm', type: 'map' }],
      questions: [
        { id: 'q1', text: 'מה מוכרים?', type: 'text', required: true, categories: [] },
        { id: 'q2', text: 'מתלים?', type: 'text', required: true, categories: ['ביגוד והנעלה'] },
      ],
    }).select().single(),
  );
  fairId = fair.id;
  const types = await ok(producer.from('stall_types').insert([
    { fair_id: fairId, code: 'M', name: 'ביתן', price: 600, sold_out: false },
    { fair_id: fairId, code: 'L', name: 'גדול', price: 800, sold_out: true },
  ]).select());
  typeId = types.find((t: any) => t.code === 'M').id;
  soldOutId = types.find((t: any) => t.code === 'L').id;
  await ok(producer.from('fair_private').insert({ fair_id: fairId, pay_app: 'bit', pay_phone: '0503333333' }).select());
});

afterAll(async () => {
  for (const id of userIds) await admin.auth.admin.deleteUser(id);
});

const answers = [{ id: 'q1', question: 'מה מוכרים?', value: 'טבעות' }];
const join = (db: Db, type = typeId, a: unknown = answers) => db.rpc('request_join', { p_fair: fairId, p_type: type, p_answers: a });

describe('who can read', () => {
  it('nothing without an account, and nothing for anonymous visitors', async () => {
    const nobody = client(env.VITE_SUPABASE_PUBLISHABLE_KEY!);
    expect(await refused(nobody.from('fairs').select())).toContain('permission denied');
    userIds.push((await nobody.auth.signInAnonymously()).data.user!.id);
    expect(await ok(nobody.from('fairs').select())).toEqual([]);
    expect(await ok(nobody.from('stalls').select())).toEqual([]);
  });

  it('a draft is visible only to its producer', async () => {
    expect(await ok(stall.from('fairs').select().eq('id', fairId))).toEqual([]);
    expect(await ok(rival.from('fairs').select().eq('id', fairId))).toEqual([]);
    expect(await ok(stall.from('stall_types').select().eq('fair_id', fairId))).toEqual([]);
    expect(await ok(producer.from('fairs').select().eq('id', fairId))).toHaveLength(1);
  });

  it('nobody can open a fair for another producer or publish by editing the row', async () => {
    expect(await refused(rival.from('fairs').insert({ producer_id: producerId, title: 'גניבה' }).select())).toContain('row-level security');
    await ok(producer.from('fairs').update({ status: 'open' }).eq('id', fairId).select());
    expect((await ok(producer.from('fairs').select('status').eq('id', fairId).single())).status).toBe('draft');
    expect(await refused(rival.rpc('set_fair_status', { p_fair: fairId, p_status: 'open' }))).toContain('רק המפיק');
    expect((await ok(producer.rpc('set_fair_status', { p_fair: fairId, p_status: 'open' }))).status).toBe('open');
    expect(await ok(stall.from('fairs').select().eq('id', fairId))).toHaveLength(1);
  });
});

describe('from request to payment', () => {
  let pid: number;

  it('checks the stall type and the required questions', async () => {
    expect(await refused(join(stall, soldOutId))).toContain('אזל');
    expect(await refused(join(stall, 999999))).toContain('לבחור סוג');
    expect(await refused(join(stall, typeId, []))).toContain('מה מוכרים?');
    // q2 is only for fashion stalls, so this jewellery stall is not asked for it
    const p = await ok(join(stall));
    pid = p.id;
    expect(p).toMatchObject({ status: 'pending', price: 600, type_label: 'M · ביתן' });
    expect(await refused(join(stall))).toContain('כבר שלחת');
  });

  it('cannot be written directly, nor seen by others', async () => {
    expect(await refused(stall.from('participations').update({ status: 'approved' }).eq('id', pid).select())).toContain('permission denied');
    expect(await refused(stall.from('messages').insert({ participation_id: pid, side: 'producer', body: 'x' }).select())).toContain('permission denied');
    expect(await ok(other.from('participations').select().eq('id', pid))).toEqual([]);
    expect(await ok(other.from('messages').select().eq('participation_id', pid))).toEqual([]);
    expect(await refused(other.rpc('send_message', { p_id: pid, p_body: 'היי' }))).toContain('אין גישה');
    expect(await refused(stall.rpc('answer', { p_id: pid, p_approve: true }))).toContain('מחכים לתשובה');
    expect(await refused(rival.rpc('answer', { p_id: pid, p_approve: true }))).toContain('אין גישה');
  });

  it('hides phones and payment details until the approval', async () => {
    const stallSees = async () => [
      (await ok(stall.from('producer_private').select().eq('producer_id', producerId))).length,
      (await ok(stall.from('fair_private').select().eq('fair_id', fairId))).length,
    ];
    const producerSees = async () => (await ok(producer.from('stall_private').select().eq('stall_id', stallId))).length;
    expect(await stallSees()).toEqual([0, 0]);
    expect(await producerSees()).toBe(0);
    expect((await ok(producer.rpc('answer', { p_id: pid, p_approve: true }))).status).toBe('approved');
    expect(await stallSees()).toEqual([1, 1]);
    expect(await producerSees()).toBe(1);
    expect(await ok(other.from('fair_private').select().eq('fair_id', fairId))).toEqual([]);
  });

  it('keeps the approved price when the producer changes it', async () => {
    await ok(producer.from('stall_types').update({ price: 700 }).eq('id', typeId).select());
    expect((await ok(stall.from('participations').select().eq('id', pid).single())).price).toBe(600);
  });

  it('payment: the stall reports, only the producer confirms', async () => {
    expect(await refused(stall.rpc('set_payment', { p_id: pid, p_payment: 'paid' }))).toContain('רק המפיק');
    expect((await ok(stall.rpc('set_payment', { p_id: pid, p_payment: 'reported' }))).payment).toBe('reported');
    expect((await ok(producer.rpc('set_payment', { p_id: pid, p_payment: 'paid' }))).payment).toBe('paid');
  });

  it('tells approved stalls about a new time, and shows it in their inbox', async () => {
    await ok(producer.from('fairs').update({ start_time: '09:00' }).eq('id', fairId).select());
    const row = (await ok(stall.rpc('inbox', { p_side: 'stall' }))).find((r: any) => r.participation_id === pid);
    expect(row.kind).toBe('fair_changed');
    expect(row.changes[0].field).toBe('hours');
    expect(row.unread).toBeGreaterThan(0);
    await ok(stall.rpc('mark_read', { p_id: pid }).then((r) => ({ ...r, data: r.data ?? {} })));
    const after = (await ok(stall.rpc('inbox', { p_side: 'stall' }))).find((r: any) => r.participation_id === pid);
    expect(after.unread).toBe(0);
  });

  it('map: a stall sees only its own spot, and cancelling frees it', async () => {
    const layout = { w: 20, h: 24, areas: [], spots: [{ id: 's1', label: '1' }, { id: 's2', label: '2' }] };
    await ok(producer.rpc('save_map', { p_fair: fairId, p_layout: layout }).then((r) => ({ ...r, data: {} })));
    expect(await refused(stall.rpc('save_map', { p_fair: fairId, p_layout: layout }))).toContain('רק המפיק');
    const put = (who: any, spot: string, over: object) => who.rpc('assign_spot', { p_fair: fairId, p_spot: spot, ...over }).then((r: any) => ({ ...r, data: {} }));
    await ok(put(producer, 's1', { p_id: pid }));
    await ok(put(producer, 's2', { p_manual: { name: 'ידני', phone: '0509999999' } }));
    expect(await refused(put(stall, 's2', { p_id: pid }))).toContain('רק המפיק');
    expect(await refused(put(producer, 's2', { p_id: pid }))).toContain('תפוס');
    expect(await refused(put(producer, 'nowhere', { p_id: pid }))).toContain('לא במפה');
    // a map saved from an old screen does not throw anybody out
    expect(await refused(producer.rpc('save_map', { p_fair: fairId, p_layout: { ...layout, spots: [layout.spots[0]] } }))).toContain('במקום 2 עומד דוכן');
    expect((await ok(stall.from('map_assignments').select())).map((a: any) => a.spot_id)).toEqual(['s1']);
    expect(await ok(other.from('map_assignments').select())).toEqual([]);
    expect(await ok(other.from('fair_maps').select().eq('fair_id', fairId))).toHaveLength(1);
    await ok(producer.from('fairs').update({ blocks: [{ id: 'm', type: 'map', hidden: true }] }).eq('id', fairId).select());
    expect(await ok(other.from('fair_maps').select().eq('fair_id', fairId))).toEqual([]);

    expect(await refused(stall.rpc('cancel', { p_id: pid }))).toContain('סיבה');
    expect((await ok(stall.rpc('cancel', { p_id: pid, p_reason: 'חולה' }))).status).toBe('cancelled');
    expect((await ok(producer.from('map_assignments').select().eq('fair_id', fairId))).map((a: any) => a.spot_id)).toEqual(['s2']);
    expect(await ok(stall.from('fair_private').select().eq('fair_id', fairId))).toEqual([]);
  });

  it('can ask again in the same conversation, and be declined', async () => {
    const p = await ok(join(stall));
    expect(p).toMatchObject({ id: pid, status: 'pending', price: 700, payment: 'unpaid' });
    expect((await ok(producer.rpc('answer', { p_id: pid, p_approve: false }))).status).toBe('declined');
    const kinds = (await ok(stall.from('messages').select('kind').eq('participation_id', pid).order('id'))).map((m: any) => m.kind);
    expect(kinds).toEqual(['requested', 'approved', 'paid_reported', 'paid', 'fair_changed', 'cancelled', 'requested', 'declined']);
  });
});

describe('invitations and closing', () => {
  it('an invited stall is approved as soon as it sends its details, even after closing', async () => {
    expect(await refused(rival.rpc('invite_stall', { p_fair: fairId, p_stall: otherId }))).toContain('רק המפיק');
    const inv = await ok(producer.rpc('invite_stall', { p_fair: fairId, p_stall: otherId, p_note: 'בואו!' }));
    expect(await refused(other.rpc('answer', { p_id: inv.id, p_approve: true }))).toContain('לבחור סוג');
    await ok(producer.rpc('set_fair_status', { p_fair: fairId, p_status: 'closed' }));
    expect(await refused(join(stall))).toContain('סגורה');
    expect((await ok(join(other))).status).toBe('approved');
    const row = (await ok(other.rpc('inbox', { p_side: 'stall' }))).find((r: any) => r.participation_id === inv.id);
    expect(row.unread).toBe(0);
  });

  it('cancelling the fair writes to every open conversation', async () => {
    await ok(producer.rpc('set_fair_status', { p_fair: fairId, p_status: 'cancelled' }));
    const row = (await ok(other.rpc('inbox', { p_side: 'stall' })))[0];
    expect(row.kind).toBe('fair_cancelled');
    expect(await refused(join(stall))).toContain('בוטל');
  });
});

describe('what a stall or a producer could try by hand', () => {
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const questions = [
    { id: 'power', text: 'צריכים חשמל?', type: 'yesno', options: [], required: true, categories: [] },
    { id: 'colour', text: 'צבע?', type: 'choice', options: ['אדום', 'כחול'], required: false, categories: [] },
  ];
  let maker: Db, asker: Db, second: Db, makerId: number, askerId: number;
  const open = async (over: object = {}, price = 400) => {
    const f = await ok(maker.from('fairs').insert({ producer_id: makerId, title: 'יריד', city: 'חיפה', region: 'חיפה והצפון', start_date: inDays(20), ...over }).select().single());
    const t = await ok(maker.from('stall_types').insert({ fair_id: f.id, name: 'ביתן', price }).select().single());
    await ok(maker.rpc('set_fair_status', { p_fair: f.id, p_status: 'open' }));
    return { id: f.id as number, type: t.id as number };
  };
  const ask = (who: Db, f: { id: number; type: number }, over: object = {}) => who.rpc('request_join', { p_fair: f.id, p_type: f.type, ...over });
  const end = async (f: { id: number }) => void (await admin.from('fairs').update({ start_date: inDays(-2) }).eq('id', f.id));

  beforeAll(async () => {
    [maker, asker, second] = await Promise.all([person('maker'), person('asker'), person('second')]);
    makerId = (await ok(maker.from('producers').insert({ name: 'יוצרת' }).select().single())).id;
    askerId = await makeStall(asker, 'שואל');
    await makeStall(second, 'שני');
  });

  it('the producer reads only the fair’s own questions, with answers that fit them', async () => {
    const f = await open({ questions });
    expect(await refused(ask(asker, f, { p_answers: [null] }))).toContain('חסרה תשובה');
    expect(await refused(ask(asker, f, { p_answers: [{ id: 'power', value: 'אולי' }] }))).toContain('חסרה תשובה');
    expect(await refused(ask(asker, f, { p_answers: [{ id: 'power', value: ' \n ' }] }))).toContain('חסרה תשובה');
    expect(await refused(ask(asker, f, { p_answers: 'x' }))).toContain('לא תקינות');
    const p = await ok(ask(asker, f, { p_answers: [null, 7, { id: 'power', question: 'המפיק הבטיח הנחה?', value: ' כן ' }, { id: 'colour', value: 'ירוק' }, { id: 'other', value: 'x' }] }));
    expect(p.answers).toEqual([{ id: 'power', question: 'צריכים חשמל?', value: 'כן' }]);
  });

  it('nothing changes between the sides once the fair is cancelled or over, except marking a payment', async () => {
    const [gone, over] = [await open(), await open()];
    const a = await ok(ask(asker, gone));
    const b = await ok(ask(asker, over));
    const c = await ok(ask(second, over));
    await ok(maker.rpc('answer', { p_id: b.id, p_approve: true }));
    await ok(maker.rpc('set_fair_status', { p_fair: gone.id, p_status: 'cancelled' }));
    await end(over);
    expect(await refused(maker.rpc('answer', { p_id: a.id, p_approve: true }))).toContain('בוטל');
    expect(await refused(maker.rpc('answer', { p_id: c.id, p_approve: true }))).toContain('הסתיים');
    expect(await refused(asker.rpc('cancel', { p_id: b.id, p_reason: 'x' }))).toContain('הסתיים');
    expect(await refused(maker.rpc('set_fair_status', { p_fair: over.id, p_status: 'cancelled' }))).toContain('הסתיים');
    expect(await refused(maker.from('fairs').update({ start_date: inDays(5) }).eq('id', over.id).select())).toContain('הסתיים');
    expect((await ok(maker.rpc('set_payment', { p_id: b.id, p_payment: 'paid' }))).payment).toBe('paid');
  });

  it('a published fair cannot move to the past, nor turn into a link while stalls are in it', async () => {
    const f = await open();
    await ok(ask(asker, f));
    expect(await refused(maker.from('fairs').update({ start_date: inDays(-1) }).eq('id', f.id).select())).toContain('כבר עבר');
    expect(await refused(maker.from('fairs').update({ external_url: 'https://example.com' }).eq('id', f.id).select())).toContain('לקישור');
    await ok(maker.from('stall_types').delete().eq('fair_id', f.id).select());
    expect(await refused(ask(second, { ...f, type: 0 }))).toContain('לבחור סוג');
  });

  it('a free spot has no payment to report', async () => {
    const f = await open({}, 0);
    const p = await ok(ask(asker, f));
    await ok(maker.rpc('answer', { p_id: p.id, p_approve: true }));
    expect(await refused(asker.rpc('set_payment', { p_id: p.id, p_payment: 'reported' }))).toContain('בחינם');
  });

  it('one bad row cannot spoil the lists, and nobody writes their own dates', async () => {
    const mine = () => asker.from('stalls');
    for (const bad of [{ categories: [null] }, { regions: [null] }, { photos: ['x'.repeat(501)] }, { logo: 'x'.repeat(501) }, { photos: Array(9).fill('x') }])
      expect(await refused(mine().update(bad).eq('id', askerId).select())).toMatch(/violates check/);
    expect(await refused(asker.from('stall_private').update({ whatsapp: ' ' }).eq('stall_id', askerId).select())).toMatch(/violates check/);
    const row = await ok(mine().update({ created_at: '2099-01-01T00:00:00Z' }).eq('id', askerId).select().single());
    expect(row.created_at < '2099').toBe(true);
    const f = await ok(maker.from('fairs').insert({ producer_id: makerId, title: 'עתיד', published_at: '2099-01-01T00:00:00Z' }).select().single());
    expect(f.published_at).toBeNull();
  });

  it('keeps the limits the app shows: categories of a stall and of a fair, and expected visitors', async () => {
    const mine = (categories: readonly string[]) => asker.from('stalls').update({ categories: [...categories] }).eq('id', askerId).select();
    await ok(mine(CATEGORIES.slice(0, MAX_CATEGORIES)));
    expect(await refused(mine(CATEGORIES.slice(0, MAX_CATEGORIES + 1)))).toMatch(/violates check/);
    await ok(mine(['תכשיטים']));
    const f = await ok(maker.from('fairs').insert({ producer_id: makerId, title: 'הכול', categories: [...CATEGORIES, 'אחר'], visitors: 2000 }).select().single());
    expect([f.categories.length, f.visitors]).toEqual([CATEGORIES.length + 1, 2000]);
    const expects = (visitors: number | null) => maker.from('fairs').update({ visitors }).eq('id', f.id).select().single();
    for (const visitors of [null, 1, MAX_VISITORS]) expect((await ok(expects(visitors))).visitors).toBe(visitors);
    for (const visitors of [0, -5, MAX_VISITORS + 1]) expect(await refused(expects(visitors))).toMatch(/violates check/);
  });

  it('the same first save twice makes one draft', async () => {
    const key = crypto.randomUUID();
    const save = (title: string) => maker.from('fairs').upsert({ producer_id: makerId, title, client_key: key }, { onConflict: 'client_key' }).select('id').single();
    const [a, b] = [await ok(save('א')), await ok(save('ב'))];
    expect(b.id).toBe(a.id);
    expect((await ok(maker.from('fairs').select('title').eq('id', a.id).single())).title).toBe('ב');
    expect(await refused(rival.from('fairs').upsert({ producer_id: makerId, title: 'ג', client_key: key }, { onConflict: 'client_key' }).select())).not.toBe('ALLOWED');
  });

  it('a stall sees everything that changed since it asked, and nothing from before', async () => {
    const f = await open({ start_time: '10:00', end_time: '16:00' });
    const p = await ok(ask(asker, f));
    const change = (over: object) => ok(maker.from('fairs').update(over).eq('id', f.id).select());
    const changes = async () => ((await ok(asker.rpc('inbox', { p_side: 'stall' }))).find((r: any) => r.participation_id === p.id).changes ?? []).map((c: any) => c.field);
    await change({ start_date: inDays(21) });
    await change({ start_time: '09:00' });
    await ok(maker.from('stall_types').update({ price: 450 }).eq('id', f.type).select());
    expect(await changes()).toEqual(['date', 'hours', 'price']);
    await change({ start_time: '10:00' }); // back to what it was
    expect(await changes()).toEqual(['date', 'price']);
    await ok(asker.rpc('cancel', { p_id: p.id }));
    await ok(ask(asker, f));
    expect(await changes()).toEqual([]);
  });

  it('a role stays while somebody counts on it, and a stall without the role leaves the list', async () => {
    const id = (await ok(maker.auth.getUser().then(({ data }) => ({ data: data.user, error: null })))).id;
    await ok(maker.from('profiles').insert({ id, is_producer: true, is_stall: true, active_role: 'producer' }).select());
    expect(await refused(maker.from('profiles').update({ is_producer: false, active_role: 'stall' }).eq('id', id).select())).toContain('צד המפיק נשאר');
    const free = await person('free');
    const freeId = (await free.auth.getUser()).data.user!.id;
    await ok(free.from('profiles').insert({ id: freeId, is_stall: true }).select());
    const s = await makeStall(free, 'פורש');
    await ok(free.from('profiles').update({ is_stall: false, is_producer: true, active_role: 'producer' }).eq('id', freeId).select());
    expect((await ok(maker.from('stalls').select('active').eq('id', s).single())).active).toBe(false);
    expect(await refused(maker.rpc('invite_stall', { p_fair: (await open()).id, p_stall: s }))).toContain('לא נמצא');
    await ok(free.from('profiles').update({ is_stall: true }).eq('id', freeId).select());
    expect((await ok(maker.from('stalls').select('active').eq('id', s).single())).active).toBe(true);
  });

  it('actions at the same moment run one after the other', async () => {
    const results = async (calls: PromiseLike<{ error: unknown }>[]) => (await Promise.all(calls)).filter((r) => !r.error).length;
    for (let i = 0; i < 8; i++) {
      const f = await open();
      expect(await results([ask(asker, f), ask(asker, f), ask(asker, f)])).toBe(1);
      const [p] = await ok(asker.from('participations').select().eq('fair_id', f.id));
      expect(await ok(asker.from('messages').select('id').eq('participation_id', p.id))).toHaveLength(1);
      await Promise.all([ask(second, f), maker.rpc('set_fair_status', { p_fair: f.id, p_status: 'cancelled' })]);
      for (const x of await ok(maker.from('participations').select('id').eq('fair_id', f.id))) {
        const last = (await ok(maker.from('messages').select('kind').eq('participation_id', x.id).order('id', { ascending: false }).limit(1)))[0];
        expect(last.kind).toBe('fair_cancelled'); // nobody is left waiting in a fair that was cancelled
      }
      const g = await open();
      const q = await ok(ask(asker, g));
      await ok(maker.rpc('answer', { p_id: q.id, p_approve: true }));
      await maker.rpc('save_map', { p_fair: g.id, p_layout: { w: 20, h: 24, areas: [], spots: [{ id: 's1', label: '1' }] } });
      await Promise.all([asker.rpc('cancel', { p_id: q.id, p_reason: 'x' }), maker.rpc('assign_spot', { p_fair: g.id, p_spot: 's1', p_id: q.id })]);
      expect(await ok(maker.from('map_assignments').select().eq('fair_id', g.id))).toEqual([]);
    }
  });
});

/** The migration itself runs on rows with the old names, and everything is rolled back. */
describe('from the 9 old categories to the 23 new ones', () => {
  const OLD = ['תכשיטים', 'אוכל וקינוחים', 'אמנות וקרמיקה', "אופנה וינטג'", 'נרות וטיפוח', 'עור ואקססוריז', 'צמחים ובית', 'ספרים ותקליטים', 'מוצרי מזווה'];
  const migration = readFileSync('supabase/migrations/20261219210000_categories_and_visitors.sql', 'utf8');
  const text = (s: string) => `'${s.replaceAll("'", "''")}'`;
  const after = (setup: string, read: string): any => {
    const input = `begin; alter table app.fairs drop column visitors;\n${setup}\n${migration}\n${read}\nrollback;`;
    const out = execFileSync('docker', ['exec', '-i', 'supabase_db_fairlink-v2', 'psql', '-U', 'postgres', '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-qAt'], { input, encoding: 'utf8' });
    return JSON.parse(out.trim().split('\n').at(-1)!);
  };
  const question = (id: string, categories: string[]) => ({ id, text: `שאלה ${id}`, type: 'yesno', options: [], required: true, categories });

  it('renames stalls, fairs, questions and stalls from outside the app, and only to names on the list', () => {
    const got = after(
      `insert into app.stalls (name, owner_id, categories, regions) select 'המרה ' || c, null, array[c], '{השרון}' from unnest(array[${OLD.map(text)}]) c;
       insert into app.stalls (name, owner_id, categories, category_other, regions) values ('המרה שתיים', null, array['מוצרי מזווה', 'אוכל וקינוחים'], 'צעצועים', '{השרון}');
       update app.fairs set categories = array[${OLD.map(text)}], questions = ${text(JSON.stringify([question('a', []), question('b', ["אופנה וינטג'", 'אחר'])]))} where id = ${fairId};
       insert into app.map_assignments (fair_id, spot_id, label, manual) values (${fairId}, 'zz', '99', '{"name":"ידני","category":"אוכל וקינוחים"}'), (${fairId}, 'zy', '98', '{"name":"בלי","category":""}');`,
      `select jsonb_build_object(
         'stalls', (select jsonb_agg(categories order by id) from app.stalls where name like 'המרה %'),
         'other', (select category_other from app.stalls where name = 'המרה שתיים'),
         'fair', (select jsonb_build_object('categories', categories, 'questions', questions) from app.fairs where id = ${fairId}),
         'manual', (select jsonb_agg(manual order by spot_id) from app.map_assignments where fair_id = ${fairId} and spot_id in ('zz', 'zy')));`,
    );
    const renamed = ['תכשיטים', 'אוכל', 'קרמיקה וכלי אוכל', 'ביגוד והנעלה', 'נרות וריחות', 'תיקים ואקססוריז', 'צמחים ופרחים', 'ספרים ומוזיקה', 'מעדנים ומזווה'];
    for (const name of renamed) expect(CATEGORIES).toContain(name);
    expect(got.stalls).toEqual([...renamed.map((c) => [c]), ['מעדנים ומזווה', 'אוכל']]);
    expect(got.other).toBe('צעצועים');
    expect(got.fair).toEqual({ categories: renamed, questions: [question('a', []), question('b', ['ביגוד והנעלה', 'אחר'])] });
    expect(got.manual).toEqual([{ name: 'בלי', category: '' }, { name: 'ידני', category: 'אוכל' }]);
  });

  it('a stall still sees the questions it saw, and nobody in the fair gets a message about it', () => {
    const got = after(
      `insert into app.stalls (name, owner_id, categories, regions) select 'המרה ' || c, null, array[c], '{השרון}' from unnest(array[${OLD.map(text)}]) c;
       update app.fairs set questions = ${text(JSON.stringify(OLD.map((c, i) => question(String(i), [c]))))} where id = ${fairId};
       create temp table seen as select s.id, q ->> 'id' as q, app.question_applies(q, s) as yes from app.stalls s, app.fairs f, jsonb_array_elements(f.questions) q where f.id = ${fairId} and s.name like 'המרה %';
       create temp table said as select count(*) n from app.messages;`,
      `select jsonb_build_object('yes', (select count(*) from seen where yes), 'messages', (select count(*) from app.messages) - (select n from said),
         'changed', (select count(*) from seen join app.stalls s using (id), app.fairs f, jsonb_array_elements(f.questions) x
                     where f.id = ${fairId} and x ->> 'id' = seen.q and app.question_applies(x, s) <> seen.yes));`,
    );
    expect(got).toEqual({ yes: OLD.length, messages: 0, changed: 0 });
  });
});

describe('deleting an account', () => {
  const inDays = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
  const idOf = async (db: Db) => (await db.auth.getUser()).data.user!.id;
  const bucket = (db: Db) => db.storage.from('stall-photos');
  const picture = async (db: Db) => {
    const path = `${await idOf(db)}/${crypto.randomUUID()}.jpg`;
    await ok(bucket(db).upload(path, new Blob(['x'], { type: 'image/jpeg' }), { contentType: 'image/jpeg' }));
    return path;
  };
  const done = (q: PromiseLike<{ error: { message: string } | null }>) => ok(q.then((r) => ({ data: {}, error: r.error })));
  const remove = (db: Db) => done(db.rpc('delete_account'));
  const inbox = async (db: Db, side: string) => (await ok(db.rpc('inbox', { p_side: side }))) as any[];
  const exists = async (id: string) => !!(await admin.auth.admin.getUserById(id)).data.user;

  async function producerOf(name: string) {
    const db = await person(name);
    return { db, id: (await ok(db.from('producers').insert({ name }).select().single())).id as number, user: await idOf(db) };
  }
  async function stallOf(name: string) {
    const db = await person(name);
    return { db, id: await makeStall(db, name), user: await idOf(db) };
  }
  async function fairOf(p: { db: Db; id: number }, title: string, price = 400) {
    const f = await ok(p.db.from('fairs').insert({ producer_id: p.id, title, city: 'חיפה', region: 'חיפה והצפון', start_date: inDays(20) }).select().single());
    const t = await ok(p.db.from('stall_types').insert({ fair_id: f.id, name: 'ביתן', price }).select().single());
    await done(p.db.rpc('set_fair_status', { p_fair: f.id, p_status: 'open' }));
    return { id: f.id as number, type: t.id as number };
  }
  const ask = async (s: { db: Db }, f: { id: number; type: number }) => (await ok(s.db.rpc('request_join', { p_fair: f.id, p_type: f.type }))).id as number;
  const approve = (p: { db: Db }, id: number) => done(p.db.rpc('answer', { p_id: id, p_approve: true }));
  const end = async (f: { id: number }) => void (await admin.from('fairs').update({ start_date: inDays(-2) }).eq('id', f.id));

  it('a producer cancels what is published first; the stalls keep the news after everything else is gone', async () => {
    const [p, unaware, aware] = await Promise.all([producerOf('leaver'), stallOf('unaware'), stallOf('aware')]);
    const [f, closed, past] = [await fairOf(p, 'יריד חורף'), await fairOf(p, 'יריד סגור'), await fairOf(p, 'יריד שעבר')];
    await ok(p.db.from('fairs').insert({ producer_id: p.id, title: 'טיוטה' }).select());
    const ids = [await ask(unaware, f), await ask(aware, f), await ask(unaware, past)];
    for (const id of ids) await approve(p, id);
    await end(past);
    await done(p.db.rpc('set_fair_status', { p_fair: closed.id, p_status: 'closed' }));
    for (const fn of ['check_delete_account', 'delete_account']) expect(await refused(p.db.rpc(fn))).toMatch(/לבטל.*יריד חורף.*יריד סגור/);

    await done(p.db.rpc('set_fair_status', { p_fair: f.id, p_status: 'cancelled' }));
    expect(await refused(p.db.rpc('check_delete_account'))).not.toContain('יריד חורף');
    await done(p.db.rpc('set_fair_status', { p_fair: closed.id, p_status: 'cancelled' }));
    await done(aware.db.rpc('mark_read', { p_id: ids[1] }));
    await remove(p.db);

    expect(await exists(p.user)).toBe(false);
    for (const [table, column, value] of [['producers', 'id', p.id], ['fairs', 'producer_id', p.id], ['participations', 'fair_id', f.id], ['messages', 'participation_id', ids[0]]] as const)
      expect(await ok(admin.from(table).select().eq(column, value)), table).toEqual([]);
    const news = await inbox(unaware.db, 'stall');
    expect(news).toMatchObject([{ participation_id: null, kind: 'fair_gone', side: 'producer', unread: 1, data: { fair: 'יריד חורף', date: inDays(20) } }]);
    expect((await inbox(aware.db, 'stall')).map((r) => [r.kind, r.unread])).toEqual([['fair_gone', 0]]);
  });

  it('an approved stall leaves a notice for the producer, frees its spot, and nothing else of it stays', async () => {
    const [p, s, stays] = await Promise.all([producerOf('keeper'), stallOf('goes'), stallOf('stays')]);
    const [f, other, past, gone] = [await fairOf(p, 'יריד אביב'), await fairOf(p, 'רק ביקש'), await fairOf(p, 'היה'), await fairOf(p, 'בוטל')];
    const id = await ask(s, f);
    await ask(s, other);
    for (const x of [id, await ask(stays, f), await ask(s, past), await ask(s, gone)]) await approve(p, x);
    await end(past);
    await done(p.db.rpc('set_fair_status', { p_fair: gone.id, p_status: 'cancelled' }));
    await done(s.db.rpc('set_payment', { p_id: id, p_payment: 'reported' }));
    await done(s.db.rpc('send_message', { p_id: id, p_body: 'סוד' }));
    await done(p.db.rpc('save_map', { p_fair: f.id, p_layout: { w: 20, h: 24, areas: [], spots: [{ id: 's1', label: '7' }] } }));
    await done(p.db.rpc('assign_spot', { p_fair: f.id, p_spot: 's1', p_id: id }));
    await remove(s.db);

    expect(await exists(s.user)).toBe(false);
    expect(await ok(admin.from('stalls').select().eq('id', s.id))).toEqual([]);
    expect(await ok(admin.from('stall_private').select().eq('stall_id', s.id))).toEqual([]);
    expect((await ok(p.db.from('participations').select('stall_id').eq('fair_id', f.id))).map((x: any) => x.stall_id)).toEqual([stays.id]);
    expect(await ok(p.db.from('map_assignments').select().eq('fair_id', f.id))).toEqual([]);
    const notices = (await inbox(p.db, 'producer')).filter((r) => r.participation_id === null);
    expect(notices).toEqual([expect.objectContaining({
      kind: 'stall_left', side: 'stall', unread: 1,
      data: { name: 'goes', fair: 'יריד אביב', fairId: f.id, spot: '7', price: 400, payment: 'reported' },
    })]);
    await done(p.db.rpc('mark_notices_read', { p_side: 'producer' }));
    expect((await inbox(p.db, 'producer')).filter((r) => r.participation_id === null).map((r) => r.unread)).toEqual([0]);
  });

  it('waits until every picture is gone, and the files themselves are deleted', async () => {
    const s = await stallOf('pictures');
    const path = await picture(s.db);
    const url = bucket(s.db).getPublicUrl(path).data.publicUrl;
    expect((await fetch(url)).ok).toBe(true);
    expect(await refused(s.db.rpc('delete_account'))).toContain('לא כל התמונות נמחקו');
    expect(await exists(s.user)).toBe(true);
    await ok(bucket(s.db).remove([path]));
    expect((await fetch(url)).ok).toBe(false);
    await remove(s.db);
    expect(await exists(s.user)).toBe(false);
  });

  it('notices are private, nobody writes them by hand, and only a member deletes an account', async () => {
    const [p, s, spy] = await Promise.all([producerOf('private'), stallOf('quits'), producerOf('spy')]);
    await approve(p, await ask(s, await fairOf(p, 'פרטי')));
    await remove(s.db);
    expect(await ok(p.db.from('notices').select())).toHaveLength(1);
    expect(await ok(spy.db.from('notices').select())).toEqual([]);
    expect(await refused(spy.db.from('notices').insert({ producer_id: p.id, kind: 'stall_left' }).select())).toContain('permission denied');
    expect(await refused(p.db.from('notices').delete().eq('producer_id', p.id).select())).toContain('permission denied');
    await done(spy.db.rpc('mark_notices_read', { p_side: 'producer' }));
    expect((await ok(p.db.from('notices').select('read_at')))[0].read_at).toBeNull();
    const nobody = client(env.VITE_SUPABASE_PUBLISHABLE_KEY!);
    expect(await refused(nobody.rpc('delete_account'))).toContain('permission denied');
    await nobody.auth.signInAnonymously();
    userIds.push(await idOf(nobody));
    expect(await refused(nobody.rpc('delete_account'))).toContain('צריך להתחבר');
    expect(await exists(p.user) && await exists(spy.user)).toBe(true);
  });

  it('an approval at the same moment is never lost', async () => {
    const p = await producerOf('busy');
    await Promise.all(Array.from({ length: 8 }, async (_, i) => {
      const s = await stallOf(`racer${i}`);
      const f = await fairOf(p, `מרוץ ${i}`);
      const id = await ask(s, f);
      const [answered] = await Promise.all([p.db.rpc('answer', { p_id: id, p_approve: true }), remove(s.db)]);
      const told = await ok(p.db.from('notices').select().eq('fair_id', f.id));
      expect(told).toHaveLength(answered.error ? 0 : 1);
    }));
  });
});
