/** Stall sizes: a letter, dimensions and a price, never a name. A fair that was built before may still have names. */
import { listed } from '../lib/text';
import type { Fair, StallType } from './types';

export const SIZES = ['XS', 'S', 'M', 'L', 'XL'] as const;
export type Size = (typeof SIZES)[number];

const asSize = (text: string): Size | null => SIZES.find((s) => s === text.trim().toUpperCase()) ?? null;
export const sizeOf = (t: Pick<StallType, 'code'>): Size | null => asSize(t.code);
/** "M", or the old name where there is no letter. */
export const typeName = (t: Pick<StallType, 'code' | 'name'>): string => sizeOf(t) ?? (t.code || t.name);

/** The letter to draw and colour by. Without one: whatever is closest to the dimensions. */
export function looksLike(t: Pick<StallType, 'code' | 'widthCm' | 'depthCm'>): Size {
  const size = sizeOf(t);
  if (size) return size;
  const metres = ((t.widthCm || 200) * (t.depthCm || 200)) / 10_000;
  return metres <= 1 ? 'XS' : metres <= 3 ? 'S' : metres <= 6 ? 'M' : metres <= 10 ? 'L' : 'XL';
}
export const sizeArt = (size: Size): string => `/art/sizes/${size.toLowerCase()}.webp`;

/** The label kept with a request is "code · name". Only the letter is shown: "M · M" and "M · ביתן" are both "M". */
export function sizeLabel(typeLabel: string): string {
  const [code = '', ...rest] = typeLabel.split(' · ');
  return asSize(code) ?? listed(code, rest.join(', '));
}
/** "דוכן M" */
export const stallText = (typeLabel: string): string => (asSize(sizeLabel(typeLabel)) ? `דוכן ${sizeLabel(typeLabel)}` : sizeLabel(typeLabel));

/** "XS–L", "S, M". Sizes that are sold out do not count unless all of them are. */
export function sizesText(fair: Pick<Fair, 'types'>): string {
  const on = fair.types.filter((t) => !t.soldOut);
  const all = on.length ? on : fair.types;
  const at = [...new Set(all.map((t) => (sizeOf(t) ? SIZES.indexOf(sizeOf(t)!) : -1)))].sort((a, b) => a - b);
  if (at[0] === -1) return all.map(typeName).join(', ');
  return at.length > 2 && at.at(-1)! - at[0]! === at.length - 1 ? `${SIZES[at[0]!]}–${SIZES[at.at(-1)!]}` : at.map((i) => SIZES[i]).join(', ');
}
