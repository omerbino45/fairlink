/** The fair's map: a plain grid in metres. Spots take the size of their stall type. */
import { uid } from './questions';
import { looksLike } from './sizes';
import type { Area, MapLayout, Place, Spot, StallType } from './types';

export const EMPTY_MAP: MapLayout = { w: 20, h: 24, spots: [], areas: [] };
const STEP = 0.5;
const snap = (v: number) => Math.round(v / STEP) * STEP;
const clamp = (v: number, max: number) => Math.max(0, Math.min(v, Math.max(0, max)));

const overlap = (a: Place, b: Place) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

/** Moves a place, kept on the half-metre grid and inside the map. */
export function moveTo<T extends Place>(p: T, x: number, y: number, map: Pick<MapLayout, 'w' | 'h'>): T {
  return { ...p, x: clamp(snap(x), map.w - p.w), y: clamp(snap(y), map.h - p.h) };
}

/** The first empty place, with half a metre of air around it; the corner when the map is full. */
function firstFree(map: MapLayout, w: number, h: number): { x: number; y: number } {
  const taken = [...map.spots, ...map.areas];
  for (let y = 1; y + h <= map.h; y += STEP)
    for (let x = 1; x + w <= map.w; x += STEP)
      if (!taken.some((t) => overlap({ id: '', x: x - STEP, y: y - STEP, w: w + 2 * STEP, h: h + 2 * STEP }, t))) return { x, y };
  return { x: 0, y: 0 };
}

export function addSpot(map: MapLayout, type: StallType): { map: MapLayout; spot: Spot } {
  const w = Math.min(map.w, Math.max(1, snap((type.widthCm ?? 200) / 100)));
  const h = Math.min(map.h, Math.max(1, snap((type.depthCm ?? 200) / 100)));
  const label = String(Math.max(0, ...map.spots.map((s) => Number(s.label) || 0)) + 1);
  const spot: Spot = { id: uid(), label, type: type.id, w, h, ...firstFree(map, w, h) };
  return { map: { ...map, spots: [...map.spots, spot] }, spot };
}

export function addArea(map: MapLayout, name: string): { map: MapLayout; area: Area } {
  const [w, h] = [Math.min(map.w, 4), Math.min(map.h, 2)];
  const area: Area = { id: uid(), name, w, h, ...firstFree(map, w, h) };
  return { map: { ...map, areas: [...map.areas, area] }, area };
}

/** A new map size; everything on it is pulled back inside. */
export function resizeMap(map: MapLayout, w: number, h: number): MapLayout {
  const size = { w: Math.min(200, Math.max(5, Math.round(w))), h: Math.min(200, Math.max(5, Math.round(h))) };
  const fit = <T extends Place>(p: T): T => moveTo({ ...p, w: Math.min(p.w, size.w), h: Math.min(p.h, size.h) }, p.x, p.y, size);
  return { ...size, spots: map.spots.map(fit), areas: map.areas.map(fit) };
}

/** The colour class of a stall type: one colour for each size. */
export function toneOf(typeId: number | null, types: readonly StallType[]): string {
  const type = types.find((t) => t.id === typeId);
  return type ? `tone-${looksLike(type).toLowerCase()}` : '';
}
