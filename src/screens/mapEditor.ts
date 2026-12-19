/** A plain editor: add a stall by type, drag it into place, delete it. Areas have a name and a size. */
import { assignments, getFair, getMap, saveMap } from '../api/fairs';
import { session } from '../api/session';
import { addArea, addSpot, moveTo, resizeMap, toneOf } from '../domain/map';
import type { MapLayout, Place } from '../domain/types';
import { find, html, on, type Html } from '../lib/html';
import { icon } from '../lib/icons';
import { dots } from '../lib/text';
import { UserError } from '../lib/supabase';
import { beforeLeave, forgetGuard, Redirect, up, type Params, type Screen } from '../nav';
import { actions, backLink } from '../ui/kit';
import { mapView } from '../ui/mapView';
import { travel } from '../ui/motion';
import { askToLeave } from '../ui/sheet';
import { toast } from '../ui/toast';

export async function mapEditor({ id }: Params): Promise<Screen> {
  const fair = await getFair(Number(id));
  if (!fair || fair.producerId !== session().producer?.id || fair.externalUrl || fair.status === 'cancelled') throw new Redirect('/my');
  const home = fair.status === 'draft' ? `/fair/${fair.id}/edit/page` : `/manage/${fair.id}/map`;
  const [saved, standing] = await Promise.all([getMap(fair.id), assignments(fair.id)]);
  let map: MapLayout = saved;
  let picked: string | null = null;

  const all = (): Place[] => [...map.spots, ...map.areas];
  const replace = (p: Place) => {
    map = { ...map, spots: map.spots.map((s) => (s.id === p.id ? { ...s, ...p } : s)), areas: map.areas.map((a) => (a.id === p.id ? { ...a, ...p } : a)) };
  };

  const panel = (): Html => {
    const spot = map.spots.find((s) => s.id === picked);
    const area = map.areas.find((a) => a.id === picked);
    const type = fair.types.find((t) => t.id === spot?.type);
    const size = (name: 'w' | 'h', label: string, value: number) =>
      html`<label class="flex flex-col gap-1 flex-1"><span class="hint">${label}</span><input class="field" type="number" min="1" step="0.5" inputmode="decimal" data-size="${name}" value="${value}"></label>`;
    return html`
      ${spot && html`<div class="card row justify-between"><span class="strong">${dots(`מקום ${spot.label}`, type && dots(type.code, type.name))}</span><button type="button" class="btn btn--danger btn--s" data-do="remove">${icon('trash')}מחיקה</button></div>`}
      ${area && html`<div class="card card--pad flex flex-col gap-2"><input class="field" data-area-name value="${area.name}" maxlength="30" aria-label="שם האזור"><div class="flex items-end gap-2">${size('w', 'רוחב (מטר)', area.w)}${size('h', 'אורך (מטר)', area.h)}<button type="button" class="btn btn--danger" data-do="remove" aria-label="מחיקה">${icon('trash')}</button></div></div>`}
      <div class="flex items-end gap-2"><label class="flex flex-col gap-1 flex-1"><span class="hint">רוחב המפה (מטר)</span><input class="field" type="number" min="5" max="200" inputmode="numeric" data-map="w" value="${map.w}"></label><label class="flex flex-col gap-1 flex-1"><span class="hint">אורך המפה (מטר)</span><input class="field" type="number" min="5" max="200" inputmode="numeric" data-map="h" value="${map.h}"></label></div>`;
  };
  // Above the map, so whatever is added appears right under the finger
  const adders = html`
    <div class="flex flex-wrap gap-2" role="group" aria-label="הוספה למפה">${fair.types.map((t) => html`<button type="button" class="pill ${toneOf(t.id, fair.types)}" data-do="spot" data-id="${t.id}">${icon('plus', 'icon icon--s')}<span class="map-swatch"></span>${dots(t.code, t.name)}</button>`)}<button type="button" class="pill" data-do="area">${icon('plus', 'icon icon--s')}אזור עם שם</button></div>
    ${!fair.types.length && html`<p class="hint">כדי להוסיף מקומות צריך קודם להגדיר סוגי דוכנים בעמוד היריד.</p>`}`;
  const board = (): Html => mapView(map, { types: fair.types, picked, mode: 'edit' });

  return {
    title: 'עריכת המפה',
    body: html`<div class="flex flex-col gap-4">${backLink(home, 'ביטול')}<div><h1 class="title">עריכת המפה</h1><p class="small muted">מוסיפים דוכן וגוררים למקום. משבצת אחת היא 2 מטר.</p></div>${adders}<div data-board>${board()}</div><div class="flex flex-col gap-4" data-panel>${panel()}</div></div>`,
    bar: html`<button type="button" class="btn btn--main w-full" data-do="save">שמירת המפה</button>`,
    mount(root) {
      const draw = () => {
        const scroll = root.querySelector('.map-scroll')?.scrollLeft ?? 0;
        find(root, '[data-board]').innerHTML = String(board());
        find(root, '[data-panel]').innerHTML = String(panel());
        find(root, '.map-scroll').scrollLeft = scroll;
      };
      let drag: { el: HTMLElement; id: number; place: Place; x: number; y: number; left: number; top: number } | null = null;
      on(root, 'pointerdown', '[data-place]', (el, e) => {
        if (drag || e.button) return;
        const place = all().find((p) => p.id === el.dataset.place)!;
        drag = { el, id: e.pointerId, place, x: e.clientX, y: e.clientY, left: 0, top: 0 };
        el.setPointerCapture(e.pointerId);
      });
      root.addEventListener('pointermove', (e) => {
        if (e.pointerId !== drag?.id) return;
        // Under the finger it moves freely; the half-metre grid comes in when it is dropped
        Object.assign(drag, { left: e.clientX - drag.x, top: e.clientY - drag.y });
        drag.el.classList.add('is-dragging');
        drag.el.style.transform = `translate(${drag.left}px, ${drag.top}px)`;
      });
      const drop = (e: PointerEvent) => {
        if (e.pointerId !== drag?.id) return;
        const { place, left, top } = drag;
        drag = null;
        const metre = find(root, '.map').clientWidth / map.w;
        const now = all().find((p) => p.id === place.id)!; // its name may have been typed after the finger went down
        const placed = moveTo(now, place.x + left / metre, place.y + top / metre, map);
        replace(placed);
        picked = place.id;
        draw();
        travel(find(root, `[data-place="${place.id}"]`), left - (placed.x - place.x) * metre, top - (placed.y - place.y) * metre);
      };
      root.addEventListener('pointerup', drop);
      root.addEventListener('pointercancel', drop);
      // Enter, and a screen reader, press a place without a pointer
      on(root, 'click', '[data-place]', (el) => {
        if (picked === el.dataset.place) return;
        picked = el.dataset.place!;
        draw();
        find(root, `[data-place="${picked}"]`).focus();
      });
      // Arrow keys move the focused place by half a metre
      on(root, 'keydown', '[data-place]', (el, e) => {
        const step = { ArrowLeft: [-0.5, 0], ArrowRight: [0.5, 0], ArrowUp: [0, -0.5], ArrowDown: [0, 0.5] }[e.key];
        const place = all().find((p) => p.id === el.dataset.place);
        if (!step || !place) return;
        e.preventDefault();
        replace(moveTo(place, place.x + step[0]!, place.y + step[1]!, map));
        picked = place.id;
        draw();
        find(root, `[data-place="${place.id}"]`).focus();
      });
      // The fields below the map stay as they are while somebody types in them; only the map is drawn again
      const drawBoard = () => {
        const scroll = find(root, '.map-scroll').scrollLeft;
        find(root, '[data-board]').innerHTML = String(board());
        find(root, '.map-scroll').scrollLeft = scroll;
      };
      on(root, 'change', '[data-map]', () => {
        const input = (k: 'w' | 'h') => find<HTMLInputElement>(root, `input[data-map=${k}]`);
        map = resizeMap(map, Number(input('w').value) || map.w, Number(input('h').value) || map.h);
        [input('w').value, input('h').value] = [String(map.w), String(map.h)];
        drawBoard();
      });
      on(root, 'input', '[data-size], [data-area-name]', () => {
        const area = map.areas.find((a) => a.id === picked);
        if (!area) return;
        const value = (k: 'w' | 'h') => Math.min(map[k], Math.max(1, Number(find<HTMLInputElement>(root, `[data-size=${k}]`).value) || area[k]));
        const next = { ...area, name: find<HTMLInputElement>(root, '[data-area-name]').value.trim() || area.name, w: value('w'), h: value('h') };
        replace(moveTo(next, next.x, next.y, map));
        drawBoard();
      });
      on(root, 'change', '[data-size]', (el) => {
        const area = map.areas.find((a) => a.id === picked);
        if (area) (el as HTMLInputElement).value = String(area[el.dataset.size as 'w' | 'h']); // what it really became
      });
      const idle = () => JSON.stringify(map) === JSON.stringify(saved);
      beforeLeave({ idle, leave: async () => idle() || askToLeave() });
      actions(root, {
        spot(el) {
          const added = addSpot(map, fair.types.find((t) => t.id === Number(el.dataset.id))!);
          [map, picked] = [added.map, added.spot.id];
          draw();
        },
        area() {
          const added = addArea(map, map.areas.length ? 'אזור' : 'כניסה');
          [map, picked] = [added.map, added.area.id];
          draw();
        },
        remove() {
          const spot = map.spots.find((s) => s.id === picked);
          if (standing.some((a) => a.spotId === spot?.id)) throw new UserError(`במקום ${spot!.label} עומד דוכן. קודם מפנים את המקום בלשונית "מפה", ואז מוחקים אותו.`);
          map = { ...map, spots: map.spots.filter((s) => s.id !== picked), areas: map.areas.filter((a) => a.id !== picked) };
          picked = null;
          draw();
        },
        async save() {
          await saveMap(fair.id, map);
          forgetGuard();
          toast('המפה נשמרה');
          up(home);
        },
      });
    },
  };
}
