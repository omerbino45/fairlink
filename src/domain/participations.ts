/** Rules about the connection between a stall and a fair: whose turn it is, and how it is labelled on each side. */
import { today } from '../lib/dates';
import { categoryList, fairState } from './fairs';
import type { Assignment, Fair, Participation, Role } from './types';

type F = Pick<Fair, 'status' | 'startDate' | 'endDate'>;
type P = Pick<Participation, 'initiatedBy' | 'status' | 'endedBy' | 'payment' | 'price'> & { fair: F };

/** Once a fair was cancelled or is over, nobody asks, approves or cancels any more. */
export const fairIsLive = (fair: F, now = today()): boolean => ['open', 'closed'].includes(fairState(fair, now));

/** A free spot, or a fair without a price, needs no payment. */
export const needsPayment = (p: Pick<Participation, 'price'>): boolean => (p.price ?? 0) > 0;

export type Bucket = 'you' | 'them' | 'done' | 'past' | 'ended';

/** Where a stall finds this fair in "הירידים שלי". */
export function stallBucket(p: P, fair: F, now = today()): Bucket {
  if (p.status === 'declined' || p.status === 'cancelled' || fair.status === 'cancelled') return 'ended';
  if (fairState(fair, now) === 'ended') return p.status === 'approved' ? 'past' : 'ended';
  if (p.status === 'pending') return p.initiatedBy === 'producer' ? 'you' : 'them';
  if (!needsPayment(p) || p.payment === 'paid') return 'done';
  return p.payment === 'reported' ? 'them' : 'you';
}

export interface Status {
  text: string;
  /** ok = settled, you = waits for you, them = waits for the other side, due = unpaid, '' = over */
  tone: '' | 'ok' | 'you' | 'them' | 'due';
}

export function statusOf(p: P, role: Role, now = today()): Status {
  const status = (text: string, tone: Status['tone'] = ''): Status => ({ text, tone });
  if (p.fair.status === 'cancelled') return status('היריד בוטל');
  if (p.status === 'pending' && !fairIsLive(p.fair, now)) return status('לא נענתה');
  if (p.status === 'cancelled') return status('בוטל');
  if (role === 'stall') {
    if (p.status === 'declined') return status(p.endedBy === 'stall' ? 'לא התאים לי' : 'נדחה');
    if (p.status === 'pending') return p.initiatedBy === 'producer' ? status('הוזמנת', 'you') : status('הבקשה נשלחה', 'them');
    if (!needsPayment(p)) return status('אושרת', 'ok');
    if (p.payment === 'paid') return status('אושר ושולם', 'ok');
    return p.payment === 'reported' ? status('דיווחת ששילמת', 'them') : status('אושרת, עוד לא שילמת', 'you');
  }
  if (p.status === 'declined') return status(p.endedBy === 'stall' ? 'לא התאים לדוכן' : 'נדחה');
  if (p.status === 'pending') return p.initiatedBy === 'stall' ? status('בקשה חדשה', 'you') : status('הזמנה נשלחה', 'them');
  if (!needsPayment(p)) return status('אושר', 'ok');
  if (p.payment === 'paid') return status('שולם', 'ok');
  return p.payment === 'reported' ? status('דיווחו ששילמו', 'you') : status('טרם שולם', 'due');
}

/** A new request that can still be answered. */
export const asksProducer = (p: P, now = today()): boolean => p.status === 'pending' && p.initiatedBy === 'stall' && fairIsLive(p.fair, now);

/** The producer has to act: a new request, or a payment to confirm (that one also after the fair). */
export const waitsForProducer = (p: P, now = today()): boolean =>
  asksProducer(p, now) || (p.status === 'approved' && needsPayment(p) && p.payment === 'reported' && p.fair.status !== 'cancelled');

export const GROUPS = [
  { id: 'waiting', label: 'מחכים לך' },
  { id: 'reported', label: 'דיווחו ששילמו' },
  { id: 'approved', label: 'אושרו' },
  { id: 'unpaid', label: 'עוד לא שילמו' },
  { id: 'paid', label: 'שילמו' },
  { id: 'manual', label: 'ידניים' },
  { id: 'invited', label: 'הוזמנו' },
  { id: 'ended', label: 'לא יצא לפועל' },
] as const;
export type GroupId = (typeof GROUPS)[number]['id'];

/** The filter groups a stall is counted in. A paid stall is also an approved one, and a payment to confirm also waits for the producer. */
export function groupsOf(p: P, now = today()): GroupId[] {
  if (p.status === 'pending' && !fairIsLive(p.fair, now)) return ['ended'];
  if (p.status === 'pending') return [p.initiatedBy === 'stall' ? 'waiting' : 'invited'];
  if (p.status !== 'approved') return ['ended'];
  if (p.payment === 'paid') return ['approved', 'paid'];
  if (!needsPayment(p)) return ['approved'];
  return p.payment === 'reported' ? (waitsForProducer(p, now) ? ['waiting', 'approved', 'reported'] : ['approved', 'reported']) : ['approved', 'unpaid'];
}

/** One line in the producer's list: a stall from the app, or one added by hand on the map. */
export interface Line {
  groups: GroupId[];
  categories: string[];
  participation?: Participation;
  assignment?: Assignment;
}

export function toLines(participations: readonly Participation[], assignments: readonly Assignment[], now = today()): Line[] {
  return [
    ...participations.map((p): Line => ({
      groups: groupsOf(p, now),
      categories: categoryList(p.stall),
      participation: p,
      ...(assignments.some((a) => a.participationId === p.id) && { assignment: assignments.find((a) => a.participationId === p.id)! }),
    })),
    ...assignments
      .filter((a) => a.manual)
      .map((a): Line => ({ groups: ['manual'], categories: a.manual!.category ? [a.manual!.category] : [], assignment: a })),
  ];
}

/** Counts for the two filter rows. Categories are counted inside the chosen group, so the numbers always add up. */
export function countLines(lines: readonly Line[], group: GroupId | '') {
  const groups = new Map<GroupId, number>();
  const categories = new Map<string, number>();
  for (const line of lines) {
    for (const g of line.groups) groups.set(g, (groups.get(g) ?? 0) + 1);
    if (!group || line.groups.includes(group)) for (const c of line.categories) categories.set(c, (categories.get(c) ?? 0) + 1);
  }
  return { groups, categories };
}
