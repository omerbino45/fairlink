import type { Category, PowerNeedId, PriceRangeId, Region, Tint } from './data/constants';

export type Role = 'producer' | 'vendor';

/** A stall (small business) that fair producers can book. */
export interface Vendor {
  id: number;
  name: string;
  category: Category;
  city: string;
  region: Region;
  /** null for a stall that was just added and has no reviews yet */
  rating: number | null;
  reviews: number;
  emoji: readonly [string, string];
  tint: Tint;
  price: PriceRangeId;
  power: PowerNeedId;
  /** Table / display spec, e.g. "שולחן 2 מ' + מפת פשתן" */
  table: string;
  desc: string;
  /** WhatsApp number in international format without "+" or dashes; empty when unknown */
  phone: string;
  /** Image URLs (data: or http), at most MAX_PHOTOS; the first one is the cover */
  photos: readonly string[];
  isNew: boolean;
}

/** The fair the producer is currently recruiting stalls for. */
export interface FairEvent {
  title: string;
  region: Region;
  when: string;
  categories: readonly Category[];
}

export type All = 'all';

export interface Filters {
  region: Region | All;
  category: Category | All;
  price: PriceRangeId | All;
  power: PowerNeedId | All;
}

export interface AppState {
  role: Role;
  vendors: readonly Vendor[];
  bookedIds: ReadonlySet<number>;
  /** Stalls the current user published through the vendor form, newest first */
  myVendorIds: readonly number[];
  activeEvent: FairEvent;
  filters: Filters;
}

/** What the vendor sign-up form collects before it becomes a Vendor. */
export interface VendorDraft {
  name: string;
  region: Region;
  city: string;
  category: Category;
  price: PriceRangeId;
  power: PowerNeedId;
  table: string;
  phone: string;
  desc: string;
  photos: readonly string[];
}

/** What the "new fair" form collects. */
export interface FairDraft {
  title: string;
  region: Region;
  when: string;
  categories: readonly Category[];
}
