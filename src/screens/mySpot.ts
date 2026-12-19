import { getMap, myAssignments } from '../api/fairs';
import { getParticipation } from '../api/participations';
import { session } from '../api/session';
import { sizeLabel } from '../domain/sizes';
import { html } from '../lib/html';
import { Redirect, type Params, type Screen } from '../nav';
import { listed, sizeText } from '../lib/text';
import { backLink, dayPlace, empty, hero } from '../ui/kit';
import { mapView } from '../ui/mapView';
import { followLive } from './myFairs';

/** Where a stall stands. It never learns which other spots are taken. */
export async function mySpot({ id }: Params): Promise<Screen> {
  const [p, spots] = await Promise.all([getParticipation(Number(id)), myAssignments()]);
  if (!p || p.stallId !== session().stall?.id) throw new Redirect('/my');
  const mine = spots.find((a) => a.participationId === p.id);
  const map = await getMap(p.fairId);
  const type = p.fair.types.find((t) => t.id === p.typeId);
  return {
    title: p.fair.title,
    tab: 'fairs',
    body: html`${hero({ title: p.fair.title, sub: dayPlace(p.fair), back: backLink('/my', 'הירידים שלי') })}
      <div class="flex flex-col gap-3.5 pt-3.5">${
        mine
          ? html`<div class="spot"><span class="spot-number">${mine.label}</span><span><span class="heading block">המקום שלך</span>${listed(sizeLabel(p.typeLabel), type && sizeText(type.widthCm, type.depthCm))}</span></div>
            ${map.spots.some((s) => s.id === mine.spotId) ? mapView(map, { types: p.fair.types, mine: mine.spotId }) : html`<p class="muted">המפיק עוד לא פרסם מפה.</p>`}`
          : empty('עוד לא נקבע לך מקום ביריד.', undefined, 'no-spot')
      }</div>`,
    mount: () => followLive(mine && [mine]),
  };
}
