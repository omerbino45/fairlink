import { CATEGORIES, REGIONS, isCategory, isDayKey, isRegion, type PriceRangeId } from '../data/constants';
import type { Business, BusinessDraft, Fair, FairDraft, Participation } from '../types';
import { israelToIso } from './dates';

/** Database rows (snake_case) as PostgREST returns them. */
export interface BusinessRow {
  id: number;
  owner_id: string | null;
  name: string;
  category: string;
  region: string;
  city: string;
  description: string;
  price_range: string;
  needs_power: boolean;
  has_fitting_room: boolean;
  stall_width_m: number | string;
  stall_depth_m: number | string;
  table_notes: string;
  instagram: string;
  available_days: string[];
  photos: string[];
  is_sample: boolean;
}

export interface FairRow {
  id: number;
  organizer_id: string | null;
  title: string;
  region: string;
  city: string;
  address: string;
  starts_at: string;
  ends_at: string | null;
  categories: string[];
  stall_count: number | null;
  stall_price: number | null;
  description: string;
  cover_photo: string;
  is_sample: boolean;
}

export interface ParticipationRow {
  id: number;
  fair_id: number;
  business_id: number;
  initiated_by: 'business' | 'producer';
  status: Participation['status'];
  payment: Participation['payment'];
  stall_width_m: number | string | null;
  stall_depth_m: number | string | null;
  needs_power: boolean | null;
  note: string;
}

const PRICES: readonly PriceRangeId[] = ['low', 'mid', 'high'];
const num = (v: number | string) => (typeof v === 'number' ? v : Number(v));

export function toBusiness(r: BusinessRow): Business {
  return {
    id: r.id,
    ownerId: r.owner_id,
    name: r.name,
    category: isCategory(r.category) ? r.category : CATEGORIES[0],
    region: isRegion(r.region) ? r.region : REGIONS[0],
    city: r.city,
    description: r.description,
    priceRange: (PRICES as readonly string[]).includes(r.price_range) ? (r.price_range as PriceRangeId) : 'mid',
    needsPower: r.needs_power,
    hasFittingRoom: r.has_fitting_room,
    stallWidth: num(r.stall_width_m),
    stallDepth: num(r.stall_depth_m),
    tableNotes: r.table_notes,
    instagram: r.instagram,
    availableDays: r.available_days.filter(isDayKey),
    photos: r.photos,
    isSample: r.is_sample,
  };
}

export function toFair(r: FairRow): Fair {
  return {
    id: r.id,
    organizerId: r.organizer_id,
    title: r.title,
    region: isRegion(r.region) ? r.region : REGIONS[0],
    city: r.city,
    address: r.address,
    startsAt: r.starts_at,
    endsAt: r.ends_at,
    categories: r.categories.filter(isCategory),
    stallCount: r.stall_count,
    stallPrice: r.stall_price,
    description: r.description,
    coverPhoto: r.cover_photo,
    isSample: r.is_sample,
  };
}

export function toParticipation(r: ParticipationRow): Participation {
  const hasSpec = r.stall_width_m !== null && r.stall_depth_m !== null;
  return {
    id: r.id,
    fairId: r.fair_id,
    businessId: r.business_id,
    initiatedBy: r.initiated_by,
    status: r.status,
    payment: r.payment,
    stall: hasSpec ? { width: num(r.stall_width_m!), depth: num(r.stall_depth_m!), needsPower: r.needs_power ?? false } : null,
    note: r.note,
  };
}

/** Columns written when a stall profile is saved (photos are added by the caller after upload). */
export function businessColumns(d: BusinessDraft) {
  return {
    name: d.name.trim(),
    category: d.category,
    region: d.region,
    city: d.city.trim(),
    description: d.description.trim(),
    price_range: d.priceRange,
    needs_power: d.needsPower,
    has_fitting_room: d.hasFittingRoom,
    stall_width_m: d.stallWidth,
    stall_depth_m: d.stallDepth,
    table_notes: d.tableNotes.trim(),
    instagram: d.instagram.trim().replace(/^@/, ''),
    available_days: [...d.availableDays],
  };
}

export function fairColumns(d: FairDraft) {
  return {
    title: d.title.trim(),
    region: d.region,
    city: d.city.trim(),
    address: d.address.trim(),
    starts_at: israelToIso(d.date, d.startTime),
    ends_at: d.endTime ? israelToIso(d.date, d.endTime) : null,
    categories: [...d.categories],
    stall_count: d.stallCount,
    stall_price: d.stallPrice,
    description: d.description.trim(),
  };
}
