/** What the app works with. Field names match the database columns (app schema), in camelCase. */

export type Role = 'stall' | 'producer';

export interface Profile {
  id: string;
  isStall: boolean;
  isProducer: boolean;
  activeRole: Role;
}

export interface Contact {
  whatsapp: string;
}

export interface Stall {
  id: number;
  ownerId: string | null;
  name: string;
  categories: string[];
  categoryOther: string;
  regions: string[];
  description: string;
  instagram: string;
  priceMin: number | null;
  priceMax: number | null;
  widthCm: number | null;
  depthCm: number | null;
  logo: string;
  photos: string[];
  isSample: boolean;
  createdAt: string;
  /** Present only for the owner and for a producer who approved this stall. */
  contact?: Contact | null;
}

export interface Producer {
  id: number;
  ownerId: string | null;
  name: string;
  description: string;
  instagram: string;
  logo: string;
  isSample: boolean;
  contact?: Contact | null;
}

export interface StallType {
  id: number;
  fairId: number;
  position: number;
  code: string;
  name: string;
  price: number;
  widthCm: number | null;
  depthCm: number | null;
  fits: string;
  suits: string;
  soldOut: boolean;
}

export type BlockType = 'text' | 'photos' | 'types' | 'provides' | 'map' | 'logistics' | 'terms' | 'link' | 'participants';

export interface Provided {
  name: string;
  note: string;
}

/** One piece of a fair page. Each type uses only some of the fields. */
export interface Block {
  id: string;
  type: BlockType;
  hidden?: boolean;
  title?: string;
  text?: string;
  url?: string;
  photos?: string[];
  items?: Provided[];
}

export interface Question {
  id: string;
  text: string;
  type: 'text' | 'yesno' | 'choice';
  options: string[];
  required: boolean;
  /** Empty = every stall. */
  categories: string[];
}

export interface Answer {
  id: string;
  question: string;
  value: string;
}

export type FairStatus = 'draft' | 'open' | 'closed' | 'cancelled';

export interface Fair {
  id: number;
  producerId: number;
  title: string;
  region: string;
  city: string;
  address: string;
  startDate: string | null;
  endDate: string | null;
  startTime: string | null;
  endTime: string | null;
  categories: string[];
  /** How many the producer expects. Null = not filled in. */
  visitors: number | null;
  cover: string;
  status: FairStatus;
  externalUrl: string;
  blocks: Block[];
  questions: Question[];
  isSample: boolean;
  publishedAt: string | null;
  producer: Producer;
  types: StallType[];
}

export interface PayDetails {
  payApp: '' | 'bit' | 'paybox' | 'both';
  payPhone: string;
  payText: string;
  payDue: string | null;
}

export interface Participation {
  id: number;
  fairId: number;
  stallId: number;
  initiatedBy: Role;
  status: 'pending' | 'approved' | 'declined' | 'cancelled';
  endedBy: Role | null;
  reason: string;
  typeId: number | null;
  typeLabel: string;
  price: number | null;
  answers: Answer[];
  photos: string[];
  note: string;
  payment: 'unpaid' | 'reported' | 'paid';
  createdAt: string;
  updatedAt: string;
  fair: Fair;
  stall: Stall;
}

export interface Change {
  field: 'date' | 'hours' | 'place' | 'price';
  from: unknown;
  to: unknown;
}

export type MessageKind =
  | 'text' | 'requested' | 'invited' | 'approved' | 'declined' | 'cancelled'
  | 'paid_reported' | 'paid' | 'unpaid' | 'fair_changed' | 'fair_cancelled'
  | NoticeKind;
/** The other side deleted its account, and the conversation is gone with it. */
export type NoticeKind = 'stall_left' | 'fair_gone';

export interface Message {
  id: number;
  participationId: number;
  side: Role;
  kind: MessageKind;
  body: string;
  data: { type?: string; price?: number | null; auto?: boolean; reason?: string; changes?: Change[] } & NoticeData;
  createdAt: string;
}

export interface NoticeData {
  /** The stall that left. */
  name?: string;
  fair?: string;
  fairId?: number | null;
  date?: string;
  spot?: string | null;
  payment?: Participation['payment'];
}

/** The newest message of a conversation, and what is unread in it. A notice has no conversation. */
export interface InboxRow extends Omit<Message, 'id' | 'participationId'> {
  participationId: number | null;
  unread: number;
  changes: Change[] | null;
  changedAt: string | null;
}

/** Places on the map are in metres, from the top left corner. */
export interface Place {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface Spot extends Place {
  label: string;
  type: number | null;
}
export interface Area extends Place {
  name: string;
}
export interface MapLayout {
  w: number;
  h: number;
  spots: Spot[];
  areas: Area[];
}

export interface ManualStall {
  name: string;
  category: string;
  phone: string;
  instagram: string;
  note: string;
  paid: boolean;
}

export interface Assignment {
  fairId: number;
  spotId: string;
  label: string;
  participationId: number | null;
  manual: ManualStall | null;
}
