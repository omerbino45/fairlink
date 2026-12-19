import { describe, expect, it } from 'vitest';
import { listed } from '../lib/text';
import { coverOf, coverUrl, placeOf } from './covers';
import { changeLine, changeText, eventText } from './events';
import { endsBeforeStart, fairFeed, fairState, NO_FAIR_FILTERS, NO_STALL_FILTERS, nextFair, priceRange, soldOut, stallFeed } from './fairs';
import { addArea, addSpot, EMPTY_MAP, moveTo, resizeMap, toneOf } from './map';
import { countLines, groupsOf, stallBucket, statusOf, toLines } from './participations';
import { applies, earlierAnswer, questionProblem, summarize } from './questions';
import { looksLike, sizeLabel, sizesText, stallText, typeName } from './sizes';
import type { Assignment, Fair, Participation, Question, Stall, StallType } from './types';

const NOW = '2027-01-05';
const plain = (s: string) => s.replace(/[\u2060\u2066-\u2069]/g, '');
const type = (over: Partial<StallType> = {}): StallType => ({
  id: 1, fairId: 1, position: 0, code: 'M', name: 'ביתן', price: 600, widthCm: 200, depthCm: 250, fits: '', suits: '', soldOut: false, ...over,
});
const fair = (over: Partial<Fair> = {}): Fair => ({
  id: 1, producerId: 1, title: 'יריד', region: 'השרון', city: 'רעננה', address: '', startDate: '2027-01-08', endDate: null, startTime: null,
  endTime: null, categories: [], visitors: null, cover: '', status: 'open', externalUrl: '', blocks: [], questions: [], isSample: false, publishedAt: null,
  producer: { id: 1, ownerId: null, name: 'מפיקה', description: '', instagram: '', logo: '', isSample: false }, types: [type()], ...over,
});
const stall = (over: Partial<Stall> = {}): Stall => ({
  id: 1, ownerId: null, name: 'דוכן', categories: ['תכשיטים'], categoryOther: '', regions: ['השרון'], description: '', instagram: '', priceMin: null,
  priceMax: null, widthCm: null, depthCm: null, logo: '', photos: [], isSample: false, createdAt: '2027-01-01', ...over,
});
const part = (over: Partial<Participation> = {}): Participation => ({
  id: 1, fairId: 1, stallId: 1, initiatedBy: 'stall', status: 'pending', endedBy: null, reason: '', typeId: 1, typeLabel: 'M', price: 600, answers: [],
  photos: [], note: '', payment: 'unpaid', createdAt: '', updatedAt: '', fair: fair(), stall: stall(), ...over,
});

describe('fairs', () => {
  it('ends by itself the day after the last day', () => {
    expect(fairState(fair({ startDate: '2027-01-05' }), NOW)).toBe('open');
    expect(fairState(fair({ startDate: '2027-01-04' }), NOW)).toBe('ended');
    expect(fairState(fair({ startDate: '2027-01-04', endDate: '2027-01-06' }), NOW)).toBe('open');
    expect(fairState(fair({ status: 'cancelled', startDate: '2027-01-01' }), NOW)).toBe('cancelled');
    expect(fairState(fair({ status: 'draft', startDate: null }), NOW)).toBe('draft');
  });

  it('notices an end before the start, but not a fair that goes on into the night', () => {
    const hours = (startTime: string | null, endTime: string | null, endDate: string | null = null) => endsBeforeStart(fair({ startTime, endTime, endDate }));
    expect(hours('17:00', '16:00')).toBe(true);
    expect(hours('10:00:00', '10:00')).toBe(true);
    expect(hours('20:00', '02:00')).toBe(false);
    expect(hours('10:00', '16:00')).toBe(false);
    expect(hours('10:00', null)).toBe(false);
    expect(hours('18:00', '14:00', '2027-01-09')).toBe(false);
  });

  it('shows the price range of the types that are left', () => {
    expect(plain(priceRange(fair({ types: [type({ price: 400 }), type({ price: 800 })] })))).toBe('400–800 ₪');
    expect(plain(priceRange(fair({ types: [type({ price: 400 }), type({ price: 800, soldOut: true })] })))).toBe('400 ₪');
    expect(priceRange(fair({ types: [type({ price: 0 })] }))).toBe('חינם');
    expect(priceRange(fair({ types: [] }))).toBe('');
  });

  it('orders the stall feed: own regions, then date, sold out last, and only open fairs', () => {
    const list = [
      fair({ id: 1, region: 'הדרום', startDate: '2027-01-06' }),
      fair({ id: 2, startDate: '2027-02-01' }),
      fair({ id: 3, startDate: '2027-01-10' }),
      fair({ id: 4, startDate: '2027-01-07', types: [type({ soldOut: true })] }),
      fair({ id: 5, status: 'closed' }),
      fair({ id: 6, startDate: '2027-01-01' }),
      fair({ id: 7, status: 'draft' }),
    ];
    expect(soldOut(list[3]!)).toBe(true);
    expect(fairFeed(list, ['השרון'], NO_FAIR_FILTERS, NOW).map((f) => f.id)).toEqual([3, 2, 1, 4]);
  });

  it('filters by words, category and weekday', () => {
    const list = [fair({ id: 1, categories: ['תכשיטים'] }), fair({ id: 2, startDate: '2027-01-12', title: 'בזאר' })];
    const ids = (f: object) => fairFeed(list, [], { ...NO_FAIR_FILTERS, ...f }, NOW).map((x) => x.id);
    expect(ids({ category: 'אוכל' })).toEqual([2]);
    expect(ids({ weekday: '5' })).toEqual([1]);
    expect(ids({ query: 'בזאר' })).toEqual([2]);
  });

  it('shows a producer the stalls that fit the next fair first, then the newest', () => {
    const next = nextFair([fair({ id: 9, startDate: '2027-03-01' }), fair({ id: 8, categories: ['תכשיטים'] }), fair({ id: 7, status: 'draft' })], NOW);
    expect(next?.id).toBe(8);
    const list = [
      stall({ id: 1, regions: ['הדרום'], createdAt: '2027-01-04' }),
      stall({ id: 2, createdAt: '2027-01-01' }),
      stall({ id: 3, createdAt: '2027-01-03' }),
      stall({ id: 4, categories: ['צמחים ופרחים'], createdAt: '2027-01-04' }),
    ];
    expect(stallFeed(list, next, NO_STALL_FILTERS).map((s) => s.id)).toEqual([3, 2, 4, 1]);
    expect(stallFeed(list, undefined, NO_STALL_FILTERS).map((s) => s.id)).toEqual([4, 1, 3, 2]);
  });
});

describe('whose turn it is', () => {
  const bucket = (over: Partial<Participation>, f = fair()) => stallBucket(part(over), f, NOW);
  it('splits a stall’s fairs', () => {
    expect(bucket({})).toBe('them');
    expect(bucket({ initiatedBy: 'producer' })).toBe('you');
    expect(bucket({ status: 'approved' })).toBe('you');
    expect(bucket({ status: 'approved', payment: 'reported' })).toBe('them');
    expect(bucket({ status: 'approved', payment: 'paid' })).toBe('done');
    expect(bucket({ status: 'approved', price: 0 })).toBe('done');
    expect(bucket({ status: 'declined' })).toBe('ended');
    expect(bucket({ status: 'approved', payment: 'paid' }, fair({ startDate: '2027-01-01' }))).toBe('past');
    expect(bucket({}, fair({ startDate: '2027-01-01' }))).toBe('ended');
    expect(bucket({ status: 'approved' }, fair({ status: 'cancelled' }))).toBe('ended');
  });

  it('labels each side differently', () => {
    expect(statusOf(part({ status: 'declined', endedBy: 'producer' }), 'stall').text).toBe('נדחה');
    expect(statusOf(part({ status: 'declined', endedBy: 'stall' }), 'stall').text).toBe('לא התאים לי');
    expect(statusOf(part(), 'producer')).toEqual({ text: 'בקשה חדשה', tone: 'you' });
    expect(statusOf(part({ status: 'approved' }), 'producer').text).toBe('טרם שולם');
  });

  it('counts by state and by category, with manual stalls on their own', () => {
    expect(groupsOf(part({ status: 'approved', payment: 'paid' }))).toEqual(['approved', 'paid']);
    const manual: Assignment = {
      fairId: 1, spotId: 's2', label: '2', participationId: null,
      manual: { name: 'ידני', category: 'אוכל', phone: '', instagram: '', note: '', paid: true },
    };
    const lines = toLines([part(), part({ id: 2, status: 'approved' }), part({ id: 3, status: 'approved', payment: 'paid' })], [manual]);
    const all = countLines(lines, '');
    expect(Object.fromEntries(all.groups)).toEqual({ waiting: 1, approved: 2, unpaid: 1, paid: 1, manual: 1 });
    expect(Object.fromEntries(all.categories)).toEqual({ תכשיטים: 3, 'אוכל': 1 });
    expect(Object.fromEntries(countLines(lines, 'manual').categories)).toEqual({ 'אוכל': 1 });
  });
});

describe('questions', () => {
  const q = (over: Partial<Question> = {}): Question => ({ id: 'q', text: 'צריכים חשמל?', type: 'yesno', options: [], required: false, categories: [], ...over });
  it('asks everyone, or only the chosen categories', () => {
    expect(applies(q(), stall())).toBe(true);
    expect(applies(q({ categories: ['צמחים ופרחים'] }), stall())).toBe(false);
    expect(applies(q({ categories: ['אחר'] }), stall({ categoryOther: 'צעצועים' }))).toBe(true);
    expect(applies(q({ categories: ['אחר'] }), stall())).toBe(false);
  });
  it('fills in an earlier answer only when it still fits', () => {
    const earlier = [{ id: 'old', question: 'צריכים חשמל? ', value: 'כן' }];
    expect(earlierAnswer(q(), earlier)).toBe('כן');
    expect(earlierAnswer(q({ type: 'choice', options: ['א', 'ב'] }), earlier)).toBe('');
    expect(earlierAnswer(q({ text: 'אחרת' }), earlier)).toBe('');
  });
  it('summarizes yes/no and choices', () => {
    const a = (value: string) => [{ id: 'q', question: '', value }];
    expect(summarize([q(), q({ id: 't', type: 'text' })], [a('כן'), a('כן'), a('לא'), []])).toEqual([
      { question: 'צריכים חשמל?', counts: [{ value: 'כן', n: 2 }, { value: 'לא', n: 1 }] },
    ]);
  });
  it('finds unfinished questions', () => {
    expect(questionProblem(q({ text: ' ' }))).not.toBe('');
    expect(questionProblem(q({ type: 'choice', options: ['א'] }))).not.toBe('');
    expect(questionProblem(q())).toBe('');
  });
});

describe('mixed Hebrew, Latin and numbers', () => {
  it('keeps the order of the parts, also inside other joined text', () => {
    expect(listed("M, 2×2.5 מ'")[0]).toBe('\u2067');
    expect(listed(listed('שישי 8.1', '10:00'), 'חיפה')[0]).toBe('\u2067');
    expect(listed('Booth')[0]).toBe('\u2068');
  });
});

describe('system messages', () => {
  it('are worded for the side that reads them', () => {
    const m = { side: 'producer' as const, kind: 'declined' as const, data: {} };
    expect(eventText(m, 'stall')).toBe('המפיק דחה את הבקשה');
    expect(eventText(m, 'producer')).toBe('דחית את הבקשה');
    expect(plain(eventText({ side: 'stall', kind: 'requested', data: { type: 'M · ביתן', price: 600 } }, 'stall'))).toBe('שלחת בקשה לדוכן M ב-600 ₪');
    expect(plain(eventText({ side: 'stall', kind: 'cancelled', data: { reason: 'חולה' } }, 'producer'))).toBe('הדוכן ביטל: חולה');
    const left = (data: object) => plain(eventText({ side: 'stall', kind: 'stall_left', data }, 'producer'));
    expect(left({ spot: null, price: 400, payment: 'unpaid' })).toBe('הדוכן מחק את החשבון, וההשתתפות שלו בוטלה.');
    expect(left({ spot: '7', price: 400, payment: 'paid' })).toBe('הדוכן מחק את החשבון, וההשתתפות שלו בוטלה. מקום 7 במפה התפנה. סומן שהוא שילם 400 ₪.');
  });
  it('say what changed', () => {
    const c = changeText({ field: 'hours', from: ['09:00:00', '15:00:00'], to: ['10:00:00', '16:00:00'] });
    expect([c.title, plain(c.now), plain(c.before)]).toEqual(['השעות השתנו', '10:00–16:00', '09:00–15:00']);
    expect(plain(changeLine({ field: 'hours', from: null, to: ['10:00:00', '16:00:00'] }))).toBe('השעות השתנו ל-10:00–16:00');
    expect(plain(changeLine({ field: 'place', from: '', to: 'הנמל, חיפה' }))).toBe('המקום השתנה: הנמל, חיפה');
  });
});

describe('map', () => {
  it('adds numbered spots in free places, in the size of the type', () => {
    const one = addSpot(EMPTY_MAP, type());
    const two = addSpot(one.map, type());
    expect(one.spot).toMatchObject({ label: '1', w: 2, h: 2.5, x: 1, y: 1 });
    expect(two.spot.label).toBe('2');
    expect(two.spot.x).toBeGreaterThanOrEqual(3.5);
  });
  it('moves on the half-metre grid and never leaves the map', () => {
    const { spot } = addSpot(EMPTY_MAP, type());
    expect(moveTo(spot, 4.3, 7.8, EMPTY_MAP)).toMatchObject({ x: 4.5, y: 8 });
    expect(moveTo(spot, 99, -4, EMPTY_MAP)).toMatchObject({ x: 18, y: 0 });
  });
  it('pulls everything inside when the map shrinks', () => {
    const { map } = addArea({ ...addSpot(EMPTY_MAP, type()).map }, 'במה');
    const small = resizeMap({ ...map, spots: map.spots.map((s) => moveTo(s, 18, 20, map)) }, 10, 10);
    expect(small.spots[0]).toMatchObject({ x: 8, y: 7.5 });
  });
  it('colours by size', () => {
    expect(toneOf(7, [type({ id: 5 }), type({ id: 7, code: 'XL' })])).toBe('tone-xl');
    expect(toneOf(null, [])).toBe('');
  });
});

describe('stall sizes', () => {
  it('shows the letter, and an old name only where there is no letter', () => {
    expect([typeName(type()), typeName(type({ code: 'm', name: 'M' })), typeName(type({ code: '', name: 'שולחן' }))]).toEqual(['M', 'M', 'שולחן']);
    expect(['M · M', 'M · ביתן', 'M', 'שולחן'].map((l) => plain(sizeLabel(l)))).toEqual(['M', 'M', 'M', 'שולחן']);
    expect(plain(sizeLabel('A · עמדה'))).toBe('A, עמדה');
    expect([stallText('S · S'), plain(stallText('שולחן'))]).toEqual(['דוכן S', 'שולחן']);
  });
  it('draws a type without a letter by its dimensions', () => {
    expect(looksLike(type({ code: '', widthCm: 180, depthCm: 80 }))).toBe('S');
    expect(looksLike(type({ code: '', widthCm: 300, depthCm: 300 }))).toBe('L');
    expect(looksLike(type({ code: 'XS', widthCm: 600, depthCm: 600 }))).toBe('XS');
  });
  it('sums up the sizes of a fair', () => {
    const of = (...codes: string[]) => sizesText({ types: codes.map((code) => type({ code: code.replace('-', ''), soldOut: code.startsWith('-') })) });
    expect([of('XS', 'S', 'M', 'L'), of('S', 'M'), of('M'), of('S', 'M', '-L'), of('S', 'M', 'XL'), of('-S'), of()]).toEqual(['XS–L', 'S, M', 'M', 'S, M', 'S, M, XL', 'S', '']);
  });
});

describe('the picture of a fair', () => {
  it('is one of ours in its day or night version, or the uploaded photo as it is', () => {
    expect(coverUrl(fair({ cover: coverOf('bar'), startTime: '19:00' }))).toBe('/art/covers/bar-night.webp');
    expect(coverUrl(fair({ cover: coverOf('bar'), startTime: '10:00' }))).toBe('/art/covers/bar-day.webp');
    expect(coverUrl(fair({ cover: '/photos/hero-1.jpg', startTime: '19:00' }))).toBe('/photos/hero-1.jpg');
    expect([placeOf(''), placeOf('art:nowhere'), placeOf('art:port'), placeOf('https://x/y.jpg')]).toEqual(['square', 'square', 'port', null]);
  });
});
