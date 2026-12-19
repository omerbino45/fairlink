import { getMap, myAssignments } from '../api/fairs';
import { getParticipation } from '../api/participations';
import { session } from '../api/session';
import { whenWhere } from '../domain/fairs';
import { html } from '../lib/html';
import { Redirect, type Params, type Screen } from '../nav';
import { backLink, empty } from '../ui/kit';
import { mapView } from '../ui/mapView';
import { followLive } from './myFairs';

/** Where a stall stands. It never learns which other spots are taken. */
export async function mySpot({ id }: Params): Promise<Screen> {
  const p = await getParticipation(Number(id));
  if (!p || p.stallId !== session().stall?.id) throw new Redirect('/my');
  const mine = (await myAssignments()).find((a) => a.participationId === p.id);
  const map = await getMap(p.fairId);
  return {
    title: p.fair.title,
    tab: 'fairs',
    body: html`<div class="flex flex-col gap-4">${backLink('/my')}
      <div><h1 class="title">${p.fair.title}</h1><p class="small muted">${whenWhere(p.fair)}</p></div>
      ${mine
        ? html`<div class="card card--call card--pad flex items-center gap-4"><span class="title nums">${mine.label}</span><span><span class="strong block">המקום שלך</span><span class="small">${p.typeLabel}</span></span></div>
            ${map.spots.some((s) => s.id === mine.spotId) ? mapView(map, { types: p.fair.types, mine: mine.spotId }) : html`<p class="muted">המפיק עוד לא פרסם מפה.</p>`}`
        : empty('עוד לא נקבע לך מקום ביריד.')}</div>`,
    mount: () => followLive(mine && [mine]),
  };
}
