import { REGIONS, isCategory, isDayKey, isRegion, lookupCity } from '../data/constants';
import type { Business, BusinessDraft, Fair, FairDraft, Participation } from '../types';
import { israelToIso } from './dates';

/** Database rows (snake_case) as PostgREST returns them. */
export interface BusinessRow {
  id: number;
  owner_id: string | null;
  name: string;
  categories: string[];
  category_other: string;
  region: string;
  city: string;
  description: string;
  price_min: number;
  price_max: number;
  needs_power: boolean;
  power_note: string;
  has_fitting_room: boolean | null;
  stall_width_cm: number;
  stall_depth_cm: number;
  table_notes: string;
  instagram: string;
  available_days: string[];
  evenings: boolean;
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
  price_note: string;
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
  stall_width_cm: number | null;
  stall_depth_cm: number | null;
  needs_power: boolean | null;
  note: string;
}

export function toBusiness(r: BusinessRow): Business {
  return {
    id: r.id,
    ownerId: r.owner_id,
    name: r.name,
    categories: r.categories.filter(isCategory),
    categoryOther: r.category_other,
    region: isRegion(r.region) ? r.region : REGIONS[0],
    city: r.city,
    description: r.description,
    priceMin: r.price_min,
    priceMax: r.price_max,
    needsPower: r.needs_power,
    powerNote: r.power_note,
    hasFittingRoom: r.has_fitting_room,
    widthCm: r.stall_width_cm,
    depthCm: r.stall_depth_cm,
    tableNotes: r.table_notes,
    instagram: r.instagram,
    availableDays: r.available_days.filter(isDayKey),
    evenings: r.evenings,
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
    priceNote: r.price_note,
    description: r.description,
    coverPhoto: r.cover_photo,
    isSample: r.is_sample,
  };
}

export function toParticipation(r: ParticipationRow): Participation {
  const hasSpec = r.stall_width_cm !== null && r.stall_depth_cm !== null;
  return {
    id: r.id,
    fairId: r.fair_id,
    businessId: r.business_id,
    initiatedBy: r.initiated_by,
    status: r.status,
    payment: r.payment,
    stall: hasSpec ? { widthCm: r.stall_width_cm!, depthCm: r.stall_depth_cm!, needsPower: r.needs_power ?? false } : null,
    note: r.note,
  };
}

/** City in its official spelling and the region it belongs to; unknown cities keep the typed name and picked region. */
export function resolvePlace(city: string, region: BusinessDraft['region']) {
  const known = lookupCity(city);
  return known ? { city: known.name, region: known.region } : { city: city.trim(), region };
}

/** Columns written when a stall profile is saved (photos are added by the caller after upload). */
export function businessColumns(d: BusinessDraft) {
  const place = resolvePlace(d.city, d.region);
  return {
    name: d.name.trim(),
    categories: [...d.categories],
    category_other: d.categoryOther.trim(),
    region: place.region,
    city: place.city,
    description: d.description.trim(),
    price_min: Math.round(d.priceMin),
    price_max: Math.round(d.priceMax),
    needs_power: d.needsPower,
    power_note: d.needsPower ? d.powerNote.trim() : '',
    has_fitting_room: d.hasFittingRoom,
    stall_width_cm: Math.round(d.widthCm),
    stall_depth_cm: Math.round(d.depthCm),
    table_notes: d.tableNotes.trim(),
    instagram: d.instagram.trim().replace(/^@/, ''),
    available_days: [...d.availableDays],
    evenings: d.evenings,
  };
}

/** Columns written when a fair is created or edited (cover photo is added by the caller after upload). */
export function fairColumns(d: FairDraft) {
  const place = resolvePlace(d.city, d.region);
  const endDate = d.endDate && d.endDate >= d.startDate ? d.endDate : d.startDate;
  return {
    title: d.title.trim(),
    region: place.region,
    city: place.city,
    address: d.address.trim(),
    starts_at: israelToIso(d.startDate, d.startTime),
    ends_at: d.endTime ? israelToIso(endDate, d.endTime) : endDate !== d.startDate ? israelToIso(endDate, d.startTime) : null,
    categories: [...d.categories],
    stall_count: d.stallCount,
    stall_price: d.stallPrice,
    price_note: d.priceNote.trim(),
    description: d.description.trim(),
  };
}
