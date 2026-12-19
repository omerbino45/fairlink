/** Fairs, their stall types, payment details and map. */
import type { Assignment, Fair, FairStatus, ManualStall, MapLayout, PayDetails, Producer, Stall, StallType } from '../domain/types';
import { EMPTY_MAP } from '../domain/map';
import { today } from '../lib/dates';
import { act, keepAs, Outdated, supabase, take } from '../lib/supabase';
import { fromRow, toRow } from './rows';
import { session } from './session';

export const FAIR_COLUMNS = '*, producer:producers(*, contact:producer_private(whatsapp)), types:stall_types(*)';

export function toFair(row: unknown): Fair {
  const fair = fromRow<Fair>(row);
  return { ...fair, types: [...(fair.types ?? [])].sort((a, b) => a.position - b.position || a.id - b.id) };
}

const oneFair = (id: number) => supabase.from('fairs').select(FAIR_COLUMNS).eq('id', id).maybeSingle();
/** Every fair in a list is complete, so its own page can open from it. */
function toFairs(rows: { id: number }[]): Fair[] {
  for (const row of rows) keepAs(oneFair(row.id), row);
  return rows.map(toFair);
}

/** Open and not over yet. "Over" is not stored, so the days are checked here. */
export async function openFairs(): Promise<Fair[]> {
  const coming = `end_date.gte.${today()},and(end_date.is.null,start_date.gte.${today()})`;
  return toFairs(await take(supabase.from('fairs').select(FAIR_COLUMNS).eq('status', 'open').or(coming).order('start_date').limit(500)));
}

export async function fairsOf(producerId: number): Promise<Fair[]> {
  return toFairs(await take(supabase.from('fairs').select(FAIR_COLUMNS).eq('producer_id', producerId).order('start_date', { nullsFirst: true })));
}
export const myFairs = (): Promise<Fair[]> => fairsOf(session().producer!.id);

export async function getFair(id: number): Promise<Fair | null> {
  const row = await take(oneFair(id));
  return row ? toFair(row) : null;
}

export type FairDraft = Partial<
  Pick<Fair, 'title' | 'region' | 'city' | 'address' | 'startDate' | 'endDate' | 'startTime' | 'endTime' | 'categories' | 'visitors' | 'cover' | 'externalUrl' | 'blocks' | 'questions'>
>;

/**
 * Creates a draft. `key` is made up once per form: when the answer to the first attempt was lost on the way, trying
 * again finds the same draft instead of adding a second one.
 */
export async function createFair(key: string, draft: FairDraft): Promise<number> {
  const row = { ...toRow(draft), producer_id: session().producer!.id, client_key: key };
  return (await take(supabase.from('fairs').upsert(row, { onConflict: 'client_key' }).select('id').single())).id as number;
}

/** Updates a fair. A form that was opened as a draft may not touch the fair once it was published or deleted elsewhere. */
export async function saveFair(id: number, draft: FairDraft, asDraft = false): Promise<void> {
  let query = supabase.from('fairs').update(toRow(draft)).eq('id', id);
  if (asDraft) query = query.eq('status', 'draft');
  if (!(await take(query.select('id').maybeSingle()))) throw new Outdated(asDraft ? 'הטיוטה כבר פורסמה או נמחקה במקום אחר.' : 'היריד לא נמצא.');
}

/** A type that can be saved: it has a name, and a price that was typed on purpose (0 = free). NaN = not filled in, or wrong. */
export const typeIsReady = (t: StallType): boolean => !!t.name.trim() && !Number.isNaN(t.price) && !Number.isNaN(t.widthCm) && !Number.isNaN(t.depthCm);

/**
 * Saves the stall types on the screen and deletes the `removed` ones. New ones have a negative id until they are saved and
 * get their real id here. A type that is not filled in yet waits.
 */
export async function saveTypes(fairId: number, types: StallType[], removed: readonly number[]): Promise<void> {
  for (const [position, t] of types.entries()) {
    if (!typeIsReady(t)) continue;
    const { id, ...rest } = t;
    const row = toRow({ ...rest, name: t.name.trim(), fairId, position });
    if (id > 0) await take(supabase.from('stall_types').update(row).eq('id', id).select('id'));
    else t.id = (await take(supabase.from('stall_types').insert(row).select('id').single())).id as number;
  }
  if (removed.length) await take(supabase.from('stall_types').delete().eq('fair_id', fairId).in('id', [...removed]).select('id'));
}

export const setFairStatus = (id: number, status: FairStatus) => act(supabase.rpc('set_fair_status', { p_fair: id, p_status: status }));
export const deleteDraft = (id: number) => take(supabase.from('fairs').delete().eq('id', id).select('id'));

export const NO_PAY: PayDetails = { payApp: '', payPhone: '', payText: '', payDue: null };

/** Readable by the producer and by approved stalls; anyone else gets null. */
export async function payDetails(fairId: number): Promise<PayDetails | null> {
  return fromRow(await take(supabase.from('fair_private').select('pay_app, pay_phone, pay_text, pay_due').eq('fair_id', fairId).maybeSingle()));
}
export const savePayDetails = (fairId: number, pay: PayDetails) =>
  take(supabase.from('fair_private').upsert({ ...toRow(pay), fair_id: fairId }).select('fair_id'));

export interface Participant extends Pick<Stall, 'name' | 'logo' | 'categories' | 'categoryOther'> {
  stallId: number;
}
export const participants = async (fairId: number): Promise<Participant[]> => fromRow(await take(supabase.rpc('fair_participants', { p_fair: fairId })));

export async function getProducer(id: number): Promise<Producer | null> {
  return fromRow(await take(supabase.from('producers').select().eq('id', id).maybeSingle()));
}

/* ---------- map ---------- */
export async function getMap(fairId: number): Promise<MapLayout> {
  const row = await take(supabase.from('fair_maps').select('layout').eq('fair_id', fairId).maybeSingle());
  return (row as { layout: MapLayout } | null)?.layout ?? EMPTY_MAP;
}
export const saveMap = (fairId: number, layout: MapLayout) => take(supabase.rpc('save_map', { p_fair: fairId, p_layout: layout }));

/** The producer gets every spot; a stall gets only its own. */
export const assignments = async (fairId: number): Promise<Assignment[]> =>
  fromRow(await take(supabase.from('map_assignments').select().eq('fair_id', fairId)));

export const myAssignments = async (): Promise<Assignment[]> => fromRow(await take(supabase.from('map_assignments').select().not('participation_id', 'is', null)));

/** Puts an approved stall, or one from outside the app, on a spot. */
export const assign = (fairId: number, spotId: string, who: { participationId: number } | { manual: ManualStall }) =>
  act(supabase.rpc('assign_spot', { p_fair: fairId, p_spot: spotId, p_id: 'participationId' in who ? who.participationId : null, p_manual: 'manual' in who ? who.manual : null }));
export const unassign = (fairId: number, spotId: string) =>
  take(supabase.from('map_assignments').delete().eq('fair_id', fairId).eq('spot_id', spotId).select('spot_id'));
