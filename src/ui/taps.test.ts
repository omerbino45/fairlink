import { describe, expect, it } from 'vitest';
import { isStrayTap } from './taps';

const [one, two] = [{}, {}];
const first = { time: 1000, x: 100, y: 700, layer: one };
describe('the second tap of a double tap', () => {
  it('is ignored when another screen or panel came under the finger', () => {
    expect(isStrayTap(first, { time: 1200, x: 104, y: 703, layer: two })).toBe(true);
  });
  it('counts on the same screen, elsewhere, later, and when it is the first', () => {
    expect(isStrayTap(first, { ...first, time: 1100 })).toBe(false);
    expect(isStrayTap(first, { time: 1200, x: 100, y: 500, layer: two })).toBe(false);
    expect(isStrayTap(first, { time: 1600, x: 100, y: 700, layer: two })).toBe(false);
    expect(isStrayTap(null, first)).toBe(false);
  });
});
