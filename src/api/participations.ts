/** Requests, invitations, payments and conversations. Every change goes through a database function. */
import type { Answer, InboxRow, Message, Participation, Role, Stall } from '../domain/types';
import { act, keepAs, supabase, take } from '../lib/supabase';
import { FAIR_COLUMNS, toFair } from './fairs';
import { fromRow } from './rows';
import { role, session } from './session';

const COLUMNS = `*, fair:fairs(${FAIR_COLUMNS}), stall:stalls(*, contact:stall_private(whatsapp))`;

function toParticipation(row: unknown): Participation {
  return { ...fromRow<Participation>(row), fair: toFair((row as { fair: unknown }).fair) };
}

interface LinkRow {
  id: number;
  fair_id: number;
}
const one = (id: number) => supabase.from('participations').select(COLUMNS).eq('id', id).maybeSingle();
const inFairs = (fairIds: readonly number[]) => supabase.from('participations').select(COLUMNS).in('fair_id', [...fairIds]).order('created_at', { ascending: false });
/** Every row in a list is complete, so its own screen can open from it. */
function toParticipations(rows: LinkRow[]): Participation[] {
  for (const row of rows) keepAs(one(row.id), row);
  return rows.map(toParticipation);
}

/** All of the stall's requests and invitations. */
export async function myParticipations(): Promise<Participation[]> {
  return toParticipations(await take(supabase.from('participations').select(COLUMNS).eq('stall_id', session().stall!.id).order('updated_at', { ascending: false })));
}

/** Everyone connected to this producer's fairs, or to one fair. */
export async function participationsOf(fairIds: readonly number[]): Promise<Participation[]> {
  if (!fairIds.length) return [];
  const rows = await take<LinkRow[]>(inFairs(fairIds));
  if (fairIds.length > 1) for (const id of fairIds) keepAs(inFairs([id]), rows.filter((row) => row.fair_id === id));
  return toParticipations(rows);
}

export async function getParticipation(id: number): Promise<Participation | null> {
  const row = await take(one(id));
  return row ? toParticipation(row) : null;
}

export async function myParticipationIn(fairId: number): Promise<Participation | null> {
  if (!session().stall) return null;
  return (await myParticipations()).find((p) => p.fairId === fairId) ?? null;
}

type Row = { id: number };
export const requestJoin = (fairId: number, typeId: number | null, answers: Answer[], photos: string[], note: string): Promise<Row> =>
  act(supabase.rpc('request_join', { p_fair: fairId, p_type: typeId, p_answers: answers, p_photos: photos, p_note: note }));
export const invite = (fairId: number, stallId: number, note: string): Promise<Row> =>
  act(supabase.rpc('invite_stall', { p_fair: fairId, p_stall: stallId, p_note: note }));
export const answer = (id: number, approve: boolean): Promise<Row> => act(supabase.rpc('answer', { p_id: id, p_approve: approve }));
export const cancel = (id: number, reason = ''): Promise<Row> => act(supabase.rpc('cancel', { p_id: id, p_reason: reason }));
export const setPayment = (id: number, payment: Participation['payment']): Promise<Row> =>
  act(supabase.rpc('set_payment', { p_id: id, p_payment: payment }));

/* ---------- stalls ---------- */
const oneStall = (id: number) => supabase.from('stalls').select().eq('id', id).maybeSingle();
export async function allStalls(): Promise<Stall[]> {
  const rows = await take<{ id: number }[]>(supabase.from('stalls').select().eq('active', true).order('created_at', { ascending: false }).limit(500));
  for (const row of rows) keepAs(oneStall(row.id), row);
  return fromRow(rows);
}
export async function getStall(id: number): Promise<Stall | null> {
  return fromRow(await take(oneStall(id)));
}
export interface PastFair {
  fairId: number;
  title: string;
  city: string;
  startDate: string;
  endDate: string | null;
  cover: string;
}
export const stallHistory = async (stallId: number): Promise<PastFair[]> => fromRow(await take(supabase.rpc('stall_history', { p_stall: stallId })));

/* ---------- conversations ---------- */
export const inbox = async (side: Role = role()): Promise<InboxRow[]> => fromRow(await take(supabase.rpc('inbox', { p_side: side })));
/** The newest 1000, oldest first. */
export async function messages(participationId: number): Promise<Message[]> {
  const rows = await take<unknown[]>(supabase.from('messages').select().eq('participation_id', participationId).order('id', { ascending: false }).limit(1000));
  return fromRow(rows.reverse());
}
export const sendMessage = async (participationId: number, body: string): Promise<Message> =>
  fromRow(await take(supabase.rpc('send_message', { p_id: participationId, p_body: body })));
export const markRead = (participationId: number) => take(supabase.rpc('mark_read', { p_id: participationId }));
export const markNoticesRead = (side: Role = role()) => take(supabase.rpc('mark_notices_read', { p_side: side }));
