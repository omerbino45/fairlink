import { toneOf } from '../domain/map';
import { sizeOf, typeName } from '../domain/sizes';
import type { Assignment, MapLayout, Place, StallType } from '../domain/types';
import { html, type Html } from '../lib/html';

const CELL = 2; // each square of the grid is 2 metres
const pc = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`;
const placeStyle = (p: Place, map: Pick<MapLayout, 'w' | 'h'>): string =>
  `left:${pc(p.x, map.w)};top:${pc(p.y, map.h)};width:${pc(p.w, map.w)};height:${pc(p.h, map.h)}`;

/** "אתם כאן" never covers the number of the spot: to its right, to its left near the edge, or under it when both sides are full. */
const HERE = 5; // the room it needs, in metres
function hereStyle(own: Place, map: Pick<MapLayout, 'w' | 'h'>): string {
  const middle = `top:${pc(own.y + own.h / 2 - 0.5, map.h)}`;
  if (own.x + own.w + HERE <= map.w) return `left:${pc(own.x + own.w + 0.4, map.w)};${middle}`;
  if (own.x >= HERE) return `right:${pc(map.w - own.x + 0.4, map.w)};${middle}`;
  const under = own.y + own.h + 2 <= map.h;
  return `left:${pc(own.x, map.w)};${under ? `top:${pc(own.y + own.h + 0.4, map.h)}` : `bottom:${pc(map.h - own.y + 0.4, map.h)}`}`;
}

interface Options {
  types: readonly StallType[];
  /** A stall's own spot: marked "אתם כאן", and the others step back. */
  mine?: string;
  /** Producer only: who stands where. Spots without anyone are drawn as free. */
  assigned?: readonly Assignment[];
  picked?: string | null;
  /** Spots become buttons with data-spot; in "edit" mode areas do too. */
  mode?: 'look' | 'pick' | 'edit';
}

export function mapView(map: MapLayout, o: Options): Html {
  const mode = o.mode ?? 'look';
  const name = (id: number | null) => {
    const type = o.types.find((t) => t.id === id);
    return type ? (sizeOf(type) ?? type.code) : '';
  };
  const own = map.spots.find((s) => s.id === o.mine);
  return html`
    <div class="map-scroll"><div class="map ${mode === 'edit' && 'map--edit'}" style="aspect-ratio:${map.w}/${map.h};min-width:${map.w * 14}px;background-size:${pc(CELL, map.w)} ${pc(CELL, map.h)}">
      ${map.areas.map((a) =>
        mode === 'edit'
          ? html`<button type="button" class="map-area ${a.id === o.picked && 'is-picked'}" data-place="${a.id}" style="${placeStyle(a, map)}">${a.name}</button>`
          : html`<span class="map-area" style="${placeStyle(a, map)}">${a.name}</span>`,
      )}
      ${map.spots.map((s) => {
        const who = o.assigned?.find((a) => a.spotId === s.id);
        const cls = `${toneOf(s.type, o.types)} ${s.h >= s.w && s.h >= 2 ? 'map-tall' : ''} ${o.assigned && !who ? 'map-free' : ''} ${who?.manual ? 'map-manual' : ''} ${o.mine && s.id !== o.mine ? 'map-dim' : ''} ${s.id === o.picked || s.id === o.mine ? 'is-picked' : ''}`;
        const text = html`<span>${s.label}</span>${name(s.type) && html`<small>${name(s.type)}</small>`}`;
        if (mode === 'look') return html`<span class="${cls}" style="${placeStyle(s, map)}">${text}</span>`;
        const state = o.assigned ? (who ? 'תפוס' : 'פנוי') : '';
        return html`<button type="button" class="${cls}" data-place="${s.id}" aria-label="מקום ${s.label} ${state}" style="${placeStyle(s, map)}">${text}</button>`;
      })}
      ${own && html`<span class="map-here" dir="rtl" style="${hereStyle(own, map)}">אתם כאן</span>`}
    </div></div>
    ${mode !== 'edit' && html`<p class="flex flex-wrap gap-x-3.5 gap-y-1 pt-2.5 small muted">
      ${o.types.filter((t) => map.spots.some((s) => s.type === t.id)).map((t) => html`<span class="flex items-center gap-1.5 ${toneOf(t.id, o.types)}"><span class="map-swatch"></span>${typeName(t)}</span>`)}
      ${o.assigned && map.spots.length > 0 && html`<span class="flex items-center gap-1.5"><span class="map-swatch map-swatch--free"></span>פנוי</span>`}
      ${o.assigned?.some((a) => a.manual) && html`<span class="flex items-center gap-1.5"><span class="map-swatch--manual"></span>דוכן ידני</span>`}
    </p>`}`;
}
