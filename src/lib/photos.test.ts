import { describe, expect, it } from 'vitest';
import { MAX_PHOTOS } from '../data/constants';
import { SAMPLE_VENDORS } from '../data/sampleVendors';
import { fitToPhotoLimit, samplePhotos } from './photos';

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

describe('samplePhotos', () => {
  it('draws the requested number of SVG images, never more than 5', () => {
    const three = samplePhotos({ tint: 'rose', emoji: ['💍', '✨'], count: 3 });
    expect(three).toHaveLength(3);
    expect(three.every((src) => src.startsWith('data:image/svg+xml'))).toBe(true);
    expect(samplePhotos({ tint: 'rose', emoji: ['💍', '✨'], count: 9 })).toHaveLength(MAX_PHOTOS);
  });

  it('gives every sample stall between 1 and 5 photos', () => {
    for (const v of SAMPLE_VENDORS) {
      expect(v.photos.length).toBeGreaterThan(0);
      expect(v.photos.length).toBeLessThanOrEqual(MAX_PHOTOS);
    }
  });
});
