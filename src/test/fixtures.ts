import type { Business, Fair, Participation } from '../types';

export function business(over: Partial<Business> = {}): Business {
  return {
    id: 1,
    ownerId: null,
    name: 'דוכן',
    category: 'תכשיטים',
    region: 'השרון',
    city: 'כפר סבא',
    description: 'תיאור',
    priceRange: 'mid',
    needsPower: false,
    hasFittingRoom: false,
    stallWidth: 2,
    stallDepth: 1,
    tableNotes: '',
    instagram: '',
    availableDays: ['fri'],
    photos: ['/photos/v1-1.jpg'],
    isSample: true,
    ...over,
  };
}

export function fair(over: Partial<Fair> = {}): Fair {
  return {
    id: 1,
    organizerId: null,
    title: 'יריד',
    region: 'השרון',
    city: 'כפר סבא',
    address: 'ויצמן',
    startsAt: '2026-12-18T08:00:00.000Z', // Friday 10:00 in Israel
    endsAt: '2026-12-18T14:00:00.000Z',
    categories: [],
    stallCount: 10,
    stallPrice: 100,
    description: '',
    coverPhoto: '',
    isSample: true,
    ...over,
  };
}

export function participation(over: Partial<Participation> = {}): Participation {
  return { id: 1, fairId: 1, businessId: 1, initiatedBy: 'business', status: 'pending', payment: 'unpaid', stall: null, note: '', ...over };
}
