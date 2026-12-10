import { describe, expect, it } from 'vitest';
import { MAX_PHOTOS } from '../data/constants';
import { fitToPhotoLimit } from './photos';

describe('fitToPhotoLimit', () => {
  it('accepts everything while there is room', () => {
    expect(fitToPhotoLimit(0, ['a', 'b'])).toEqual({ accepted: ['a', 'b'], skipped: 0 });
  });

  it('keeps only the first files that fit under 5', () => {
    const picked = ['1', '2', '3', '4', '5', '6', '7'];
    expect(fitToPhotoLimit(0, picked)).toEqual({ accepted: ['1', '2', '3', '4', '5'], skipped: 2 });
    expect(fitToPhotoLimit(3, picked)).toEqual({ accepted: ['1', '2'], skipped: 5 });
  });

  it('accepts nothing when the stall already has 5 photos', () => {
    expect(fitToPhotoLimit(MAX_PHOTOS, ['x'])).toEqual({ accepted: [], skipped: 1 });
  });
});
