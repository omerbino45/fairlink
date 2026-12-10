import type { Category, DayKey, Region } from './data/constants';

/** Which side of the app the user is looking at. Every account can use both. */
export type Role = 'producer' | 'vendor';

export type ParticipationStatus = 'pending' | 'approved' | 'declined' | 'cancelled';
export type PaymentStatus = 'unpaid' | 'paid';
export type Initiator = 'business' | 'producer';

/** A stall (small business) profile. Public; edited only by its owner. */
export interface Business {
  id: number;
  ownerId: string | null;
  name: string;
  /** Up to MAX_CATEGORIES from the list */
  categories: readonly Category[];
  /** Free-text category when none of the list fits; '' when unused */
  categoryOther: string;
  /** Derived from the city */
  region: Region;
  city: string;
  description: string;
  /** Product prices in shekels */
  priceMin: number;
  priceMax: number;
  needsPower: boolean;
  /** Optional details, e.g. "one socket, 300W fridge" */
  powerNote: string;
  /** null = not answered (shown only when answered) */
  hasFittingRoom: boolean | null;
  /** Stall size in centimetres */
  widthCm: number;
  depthCm: number;
  tableNotes: string;
  instagram: string;
  availableDays: readonly DayKey[];
  evenings: boolean;
  /** Public photo URLs, at most MAX_PHOTOS; the first one is the cover */
  photos: readonly string[];
  isSample: boolean;
}

/** A fair. Public; edited only by its organizer. */
export interface Fair {
  id: number;
  organizerId: string | null;
  title: string;
  region: Region;
  city: string;
  /** Street and district */
  address: string;
  /** ISO timestamps */
  startsAt: string;
  endsAt: string | null;
  categories: readonly Category[];
  stallCount: number | null;
  /** Shekels per stall; 0 = free; null = not set */
  stallPrice: number | null;
  /** e.g. "includes a table", "double stall 250" */
  priceNote: string;
  description: string;
  coverPhoto: string;
  isSample: boolean;
}

/** Contact details shown only to the other side of an approved participation. */
export interface FairPrivate {
  fairId: number;
  contactPhone: string;
  paymentLink: string;
}
export interface BusinessPrivate {
  businessId: number;
  whatsapp: string;
}

/** The stall a business brings to one specific fair. */
export interface StallSpec {
  widthCm: number;
  depthCm: number;
  needsPower: boolean;
}

/** A business taking part in a fair: who started it, approval, payment and the stall for this fair. */
export interface Participation {
  id: number;
  fairId: number;
  businessId: number;
  initiatedBy: Initiator;
  status: ParticipationStatus;
  payment: PaymentStatus;
  /** null = the business's default */
  stall: StallSpec | null;
  /** The business's message to the organizer */
  note: string;
}

export interface FairCounts {
  approved: number;
  pending: number;
}

export type All = 'all';

/** Filters on the producer's stall catalog. */
export interface Filters {
  query: string;
  region: Region | All;
  category: Category | All;
  /** Show stalls whose cheapest product is at most this; null = any */
  maxPrice: number | null;
  power: 'yes' | 'no' | All;
}

/** Filters on the stall owner's fair board. */
export interface FairFilters {
  query: string;
  region: Region | All;
  category: Category | All;
  day: DayKey | All;
}

export type ProducerTab = 'catalog' | 'fairs';
export type VendorTab = 'myfairs' | 'board' | 'profile';

export interface AppState {
  role: Role;
  /** True until the first load from the database finishes */
  loading: boolean;
  loadError: string | null;
  userId: string | null;
  businesses: readonly Business[];
  fairs: readonly Fair[];
  counts: Readonly<Record<number, FairCounts>>;
  /** Only the participations this user is a side of (the database hides the rest) */
  participations: readonly Participation[];
  fairPrivate: Readonly<Record<number, FairPrivate>>;
  businessPrivate: Readonly<Record<number, BusinessPrivate>>;
  filters: Filters;
  fairFilters: FairFilters;
  producerTab: ProducerTab;
  vendorTab: VendorTab;
  /** The producer's fair that invitations go to and the dashboard shows */
  selectedFairId: number | null;
}

/** What the stall profile form collects. */
export interface BusinessDraft {
  name: string;
  categories: readonly Category[];
  categoryOther: string;
  city: string;
  /** Picked by hand only when the city is not a known locality */
  region: Region;
  description: string;
  priceMin: number;
  priceMax: number;
  needsPower: boolean;
  powerNote: string;
  hasFittingRoom: boolean | null;
  widthCm: number;
  depthCm: number;
  tableNotes: string;
  instagram: string;
  availableDays: readonly DayKey[];
  evenings: boolean;
  whatsapp: string;
  /** Count of photos chosen (existing + new); the files themselves are handled by the form */
  photoCount: number;
}

/** What the fair form collects. */
export interface FairDraft {
  title: string;
  city: string;
  region: Region;
  address: string;
  /** yyyy-mm-dd; endDate = startDate for a one-day fair */
  startDate: string;
  endDate: string;
  /** hh:mm, daily opening hours */
  startTime: string;
  endTime: string;
  categories: readonly Category[];
  stallCount: number | null;
  stallPrice: number | null;
  priceNote: string;
  description: string;
  contactPhone: string;
  paymentLink: string;
}
