/** Requests, invitations, payments and conversations. Every change goes through a database function. */
import type { Answer, InboxRow, Message, Participation, Role, Stall } from '../domain/types';
import { act, supabase, take } from '../lib/supabase';
import { FAIR_COLUMNS, toFair } from './fairs';
import { fromRow } from './rows';
import { role, session } from './session';

const COLUMNS = `*, fair:fairs(${FAIR_COLUMNS}), stall:stalls(*, contact:stall_private(whatsapp))`;

function toParticipation(row: unknown): Participation {
  return { ...fromRow<Participation>(row), fair: toFair((row as { fair: unknown }).fair) };
}

/** All of the stall's requests and invitations. */
export async function myParticipations(): Promise<Participation[]> {
  return (await take(supabase.from('participations').select(COLUMNS).eq('stall_id', session().stall!.id).order('updated_at', { ascending: false }))).map(toParticipation);
}

/** Everyone connected to this producer's fairs, or to one fair. */
export async function participationsOf(fairIds: readonly number[]): Promise<Participation[]> {
  if (!fairIds.length) return [];
  return (await take(supabase.from('participations').select(COLUMNS).in('fair_id', [...fairIds]).order('created_at', { ascending: false }))).map(toParticipation);
}

export async function getParticipation(id: number): Promise<Participation | null> {
  const row = await take(supabase.from('participations').select(COLUMNS).eq('id', id).maybeSingle());
  return row ? toParticipation(row) : null;
}

export async function myParticipationIn(fairId: number): Promise<Participation | null> {
  const mine = session().stall;
  if (!mine) return null;
  const row = await take(supabase.from('participations').select(COLUMNS).eq('fair_id', fairId).eq('stall_id', mine.id).maybeSingle());
  return row ? toParticipation(row) : null;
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
export async function allStalls(): Promise<Stall[]> {
  return fromRow(await take(supabase.from('stalls').select().eq('active', true).order('created_at', { ascending: false }).limit(500)));
}
export async function getStall(id: number): Promise<Stall | null> {
  return fromRow(await take(supabase.from('stalls').select().eq('id', id).maybeSingle()));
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
