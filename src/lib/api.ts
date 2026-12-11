/**
 * Everything that talks to Supabase. Each function writes to the database, then mirrors the result into the store,
 * so components only render store state. Errors are thrown as Error with a Hebrew message for the toast.
 */
import { MAX_PHOTOS } from '../data/constants';
import {
  setBusinessPrivate,
  setFairPrivate,
  upsertBusiness,
  upsertFair,
  upsertParticipation,
  removeParticipation,
  removeFair,
  type AppStore,
} from '../state/appStore';
import type { Business, BusinessDraft, Fair, FairCounts, FairDraft, Participation, ParticipationStatus, PaymentStatus, StallSpec } from '../types';
import {
  businessColumns,
  fairColumns,
  toBusiness,
  toFair,
  toParticipation,
  type BusinessRow,
  type FairRow,
  type ParticipationRow,
} from './mappers';
import { PHOTO_BUCKET, ensureSession, supabase } from './supabase';
import { normalizePhone } from './whatsapp';

function fail(context: string, error: { message: string } | null): never {
  console.error(context, error);
  throw new Error(`${context}. נסו שוב בעוד רגע.`);
}

/** Signs in (anonymously on first visit) and loads everything the screens need. */
export async function loadAll(store: AppStore): Promise<void> {
  try {
    const userId = await ensureSession();
    const [b, f, c, p] = await Promise.all([
      supabase.from('businesses').select('*').order('is_sample').order('created_at', { ascending: false }),
      supabase.from('fairs').select('*').order('starts_at'),
      supabase.rpc('fair_counts'),
      supabase.from('participations').select('*'),
    ]);
    if (b.error) fail('טעינת הדוכנים נכשלה', b.error);
    if (f.error) fail('טעינת הירידים נכשלה', f.error);
    if (c.error) fail('טעינת המונים נכשלה', c.error);
    if (p.error) fail('טעינת ההשתתפויות נכשלה', p.error);

    const counts: Record<number, FairCounts> = {};
    for (const row of c.data as { fair_id: number; approved: number; pending: number }[]) {
      counts[row.fair_id] = { approved: row.approved, pending: row.pending };
    }
    const fairs = (f.data as FairRow[]).map(toFair);
    const firstOwnFair = fairs.find((x) => x.organizerId === userId);
    store.set({
      userId,
      businesses: (b.data as BusinessRow[]).map(toBusiness),
      fairs,
      counts,
      participations: (p.data as ParticipationRow[]).map(toParticipation),
      selectedFairId: store.get().selectedFairId ?? firstOwnFair?.id ?? null,
      loading: false,
      loadError: null,
    });
    await loadPrivate(store);
  } catch (error) {
    store.set({ loading: false, loadError: loadErrorText(error) });
  }
}

/** Load failure in words for the visitor; the sign-in service answers in English. */
function loadErrorText(error: unknown): string {
  const status = (error as { status?: number } | null)?.status;
  const message = error instanceof Error ? error.message : '';
  if (status === 429 || /rate limit/i.test(message)) return 'יותר מדי כניסות חדשות מהרשת הזו בזמן קצר. נסו שוב בעוד כמה דקות.';
  if (/failed to fetch|network/i.test(message)) return 'אין חיבור לאינטרנט. בדקו את החיבור ונסו שוב.';
  return message || 'הטעינה נכשלה';
}

/** Contact details the database lets this user see (own rows, and the other side of approved participations). */
export async function loadPrivate(store: AppStore): Promise<void> {
  const [fp, bp] = await Promise.all([supabase.from('fair_private').select('*'), supabase.from('business_private').select('business_id, whatsapp')]);
  for (const r of (fp.data ?? []) as { fair_id: number; contact_phone: string; payment_link: string }[]) {
    setFairPrivate(store, { fairId: r.fair_id, contactPhone: r.contact_phone, paymentLink: r.payment_link });
  }
  for (const r of (bp.data ?? []) as { business_id: number; whatsapp: string }[]) {
    setBusinessPrivate(store, { businessId: r.business_id, whatsapp: r.whatsapp });
  }
}

/* ---------- Stall profile ---------- */

/** A photo in the profile form: one already stored (url) or a new one waiting to upload (blob). */
export type FormPhoto = { url: string; blob?: Blob };

async function uploadPhotos(userId: string, photos: readonly FormPhoto[]): Promise<string[]> {
  const urls: string[] = [];
  for (const photo of photos.slice(0, MAX_PHOTOS)) {
    if (!photo.blob) {
      urls.push(photo.url);
      continue;
    }
    const path = `${userId}/${crypto.randomUUID()}.jpg`;
    const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, photo.blob, { contentType: 'image/jpeg' });
    if (error) fail('העלאת תמונה נכשלה', error);
    urls.push(supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl);
  }
  return urls;
}

/** Deletes stored photos the user no longer uses. Best effort: a file left behind only costs space. */
async function removeStoredPhotos(urls: readonly string[]): Promise<void> {
  const marker = `/object/public/${PHOTO_BUCKET}/`;
  const paths = urls.filter((u) => u.includes(marker)).map((u) => decodeURIComponent(u.slice(u.indexOf(marker) + marker.length)));
  if (!paths.length) return;
  try {
    await supabase.storage.from(PHOTO_BUCKET).remove(paths);
  } catch {
    // ignore: the save itself already succeeded
  }
}

/** Creates or updates the user's stall profile, uploading new photos first. */
export async function saveBusiness(store: AppStore, draft: BusinessDraft, photos: readonly FormPhoto[], existing?: Business): Promise<Business> {
  const userId = await ensureSession();
  const urls = await uploadPhotos(userId, photos);
  const columns = { ...businessColumns(draft), photos: urls };
  const query = existing
    ? supabase.from('businesses').update(columns).eq('id', existing.id).select().single()
    : supabase.from('businesses').insert(columns).select().single();
  const { data, error } = await query;
  if (error || !data) fail('שמירת הפרופיל נכשלה', error);
  const business = toBusiness(data as BusinessRow);
  if (existing) await removeStoredPhotos(existing.photos.filter((u) => !urls.includes(u)));

  const whatsapp = normalizePhone(draft.whatsapp);
  const priv = await supabase.from('business_private').upsert({ business_id: business.id, whatsapp });
  if (priv.error) fail('שמירת מספר הוואטסאפ נכשלה', priv.error);

  upsertBusiness(store, business);
  setBusinessPrivate(store, { businessId: business.id, whatsapp });
  return business;
}

/* ---------- Fairs ---------- */

/** Creates a fair, or updates one of the user's fairs when `existing` is given. `cover` is a new cover photo to upload. */
export async function saveFair(store: AppStore, draft: FairDraft, cover: FormPhoto | null, existing?: Fair): Promise<Fair> {
  const userId = await ensureSession();
  const columns: Record<string, unknown> = fairColumns(draft);
  if (cover) columns.cover_photo = (await uploadPhotos(userId, [cover]))[0] ?? '';
  else if (existing && cover === null) columns.cover_photo = existing.coverPhoto;
  const query = existing
    ? supabase.from('fairs').update(columns).eq('id', existing.id).select().single()
    : supabase.from('fairs').insert(columns).select().single();
  const { data, error } = await query;
  if (error || !data) fail(existing ? 'שמירת היריד נכשלה' : 'פתיחת היריד נכשלה', error);
  const fair = toFair(data as FairRow);
  if (existing?.coverPhoto && existing.coverPhoto !== fair.coverPhoto) await removeStoredPhotos([existing.coverPhoto]);
  const priv = { fair_id: fair.id, contact_phone: normalizePhone(draft.contactPhone), payment_link: draft.paymentLink.trim() };
  const p = await supabase.from('fair_private').upsert(priv);
  if (p.error) fail('שמירת פרטי הקשר של היריד נכשלה', p.error);
  upsertFair(store, fair);
  setFairPrivate(store, { fairId: fair.id, contactPhone: priv.contact_phone, paymentLink: priv.payment_link });
  store.set({ selectedFairId: fair.id });
  return fair;
}

/** Deletes one of the user's fairs, with its applications and invitations. */
export async function deleteFair(store: AppStore, fairId: number): Promise<void> {
  const cover = store.get().fairs.find((f) => f.id === fairId)?.coverPhoto;
  const { error } = await supabase.from('fairs').delete().eq('id', fairId);
  if (error) fail('מחיקת היריד נכשלה', error);
  if (cover) await removeStoredPhotos([cover]);
  removeFair(store, fairId);
}

export async function updatePaymentLink(store: AppStore, fairId: number, paymentLink: string): Promise<void> {
  const current = store.get().fairPrivate[fairId];
  const row = { fair_id: fairId, contact_phone: current?.contactPhone ?? '', payment_link: paymentLink.trim() };
  const { error } = await supabase.from('fair_private').upsert(row);
  if (error) fail('שמירת קישור התשלום נכשלה', error);
  setFairPrivate(store, { fairId, contactPhone: row.contact_phone, paymentLink: row.payment_link });
}

/* ---------- Participations ---------- */

async function insertParticipation(
  store: AppStore,
  fairId: number,
  businessId: number,
  initiatedBy: 'business' | 'producer',
  stall: StallSpec | null,
  note = '',
): Promise<Participation> {
  const { data, error } = await supabase
    .from('participations')
    .insert({
      fair_id: fairId,
      business_id: businessId,
      initiated_by: initiatedBy,
      stall_width_cm: stall?.widthCm ?? null,
      stall_depth_cm: stall?.depthCm ?? null,
      needs_power: stall?.needsPower ?? null,
      note: note.trim(),
    })
    .select()
    .single();
  if (error?.code === '23505') throw new Error('כבר יש בקשה או הזמנה בין הדוכן הזה ליריד הזה.');
  if (error || !data) fail(initiatedBy === 'business' ? 'הגשת המועמדות נכשלה' : 'שליחת ההזמנה נכשלה', error);
  const p = toParticipation(data as ParticipationRow);
  upsertParticipation(store, p);
  return p;
}

/** A stall owner applies to a fair, with the stall they will bring to it and an optional message to the organizer. */
export function applyToFair(store: AppStore, fairId: number, businessId: number, stall: StallSpec, note = ''): Promise<Participation> {
  return insertParticipation(store, fairId, businessId, 'business', stall, note);
}

/** A producer invites a stall to one of their fairs. */
export function inviteToFair(store: AppStore, fairId: number, businessId: number): Promise<Participation> {
  return insertParticipation(store, fairId, businessId, 'producer', null);
}

async function patchParticipation(store: AppStore, id: number, patch: Record<string, unknown>, context: string): Promise<Participation> {
  const { data, error } = await supabase.from('participations').update(patch).eq('id', id).select().single();
  if (error || !data) fail(context, error);
  const p = toParticipation(data as ParticipationRow);
  upsertParticipation(store, p);
  if (p.status === 'approved') await loadPrivate(store);
  return p;
}

export function setParticipationStatus(store: AppStore, id: number, status: ParticipationStatus): Promise<Participation> {
  return patchParticipation(store, id, { status }, 'עדכון הסטטוס נכשל');
}

export function setPayment(store: AppStore, id: number, payment: PaymentStatus): Promise<Participation> {
  return patchParticipation(store, id, { payment }, 'עדכון התשלום נכשל');
}

export function setStallSpec(store: AppStore, id: number, stall: StallSpec, note?: string): Promise<Participation> {
  const patch: Record<string, unknown> = { stall_width_cm: stall.widthCm, stall_depth_cm: stall.depthCm, needs_power: stall.needsPower };
  if (note !== undefined) patch.note = note.trim();
  return patchParticipation(store, id, patch, 'עדכון מפרט הדוכן נכשל');
}

/** Withdraws a pending application or invitation. */
export async function withdrawParticipation(store: AppStore, id: number): Promise<void> {
  const { error } = await supabase.from('participations').delete().eq('id', id);
  if (error) fail('הביטול נכשל', error);
  removeParticipation(store, id);
}
