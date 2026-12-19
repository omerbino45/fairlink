import { describe, expect, it } from 'vitest';
import { optionsOf } from '../domain/questions';
import { handle, instagramUrl, plain, sizeText } from './text';

describe('instagram', () => {
  it('finds the name in whatever was pasted', () => {
    for (const typed of ['@my.stall', 'my.stall', ' my.stall ', 'instagram.com/my.stall', 'www.instagram.com/my.stall/', 'https://www.instagram.com/my.stall?igsh=1', 'http://instagram.com/my.stall/'])
      expect(handle(typed)).toBe('my.stall');
    expect(instagramUrl('instagram.com/my.stall')).toBe('https://www.instagram.com/my.stall/');
  });
});

describe('sizes and options', () => {
  it('shows a size also when only one side is known', () => {
    expect(plain(sizeText(200, 250))).toBe("2×2.5 מ'");
    expect(sizeText(200, null)).toBe("רוחב 2 מ'");
    expect(sizeText(null, 150)).toBe("עומק 1.5 מ'");
    expect(sizeText(null, null)).toBe('');
  });
  it('reads one option per line, once', () => {
    expect(optionsOf('אדום\n\n אדום \nכחול')).toEqual(['אדום', 'כחול']);
  });
});
