import { toneOf } from '../domain/map';
import type { Assignment, MapLayout, Place, StallType } from '../domain/types';
import { html, type Html } from '../lib/html';
import { iso } from '../lib/text';

const CELL = 2; // each square of the grid is 2 metres
const pc = (part: number, whole: number) => `${((part / whole) * 100).toFixed(3)}%`;
const placeStyle = (p: Place, map: Pick<MapLayout, 'w' | 'h'>): string =>
  `left:${pc(p.x, map.w)};top:${pc(p.y, map.h)};width:${pc(p.w, map.w)};height:${pc(p.h, map.h)}`;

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
  const code = (id: number | null) => o.types.find((t) => t.id === id)?.code ?? '';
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
        const cls = `${toneOf(s.type, o.types)} ${o.assigned && !who ? 'map-free' : ''} ${o.mine && s.id !== o.mine ? 'map-dim' : ''} ${s.id === o.picked || s.id === o.mine ? 'is-picked' : ''}`;
        const text = html`${s.label}${code(s.type) && html`<br>${code(s.type)}`}`;
        if (mode === 'look') return html`<span class="${cls}" style="${placeStyle(s, map)}">${text}</span>`;
        const state = o.assigned ? (who ? 'תפוס' : 'פנוי') : '';
        return html`<button type="button" class="${cls}" data-place="${s.id}" aria-label="מקום ${s.label} ${state}" style="${placeStyle(s, map)}">${text}</button>`;
      })}
      ${own && html`<span class="map-here" dir="rtl" style="left:${pc(Math.min(own.x + own.w + 0.4, map.w - 5), map.w)};top:${pc(own.y + own.h / 2 - 0.5, map.h)}">אתם כאן</span>`}
    </div></div>
    <p class="flex flex-wrap gap-x-4 gap-y-1 pt-2 small">
      ${o.types.filter((t) => map.spots.some((s) => s.type === t.id)).map((t) => html`<span class="flex items-center gap-1.5 ${toneOf(t.id, o.types)}"><span class="map-swatch"></span>${t.code && iso(t.code)} ${t.name}</span>`)}
      ${o.assigned && html`<span class="muted">מקווקו: פנוי</span>`}
    </p>`;
}
