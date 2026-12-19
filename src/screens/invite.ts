import { myFairs } from '../api/fairs';
import { invite, participationsOf } from '../api/participations';
import { fairState, whenWhere } from '../domain/fairs';
import { statusChip } from '../domain/participations';
import type { Stall } from '../domain/types';
import { flag, html } from '../lib/html';
import { UserError } from '../lib/supabase';
import { refresh } from '../nav';
import { actions, checkedOf, chip, valueOf } from '../ui/kit';
import { forSheet, openSheet } from '../ui/sheet';
import { toast } from '../ui/toast';

/** Picks a fair (when there is more than one) and adds a few words. */
export async function inviteSheet(stall: Stall): Promise<void> {
  const loaded = await forSheet(
    myFairs().then(async (all) => {
      const mine = all.filter((f) => ['open', 'closed'].includes(fairState(f)) && !f.externalUrl);
      const linked = (await participationsOf(mine.map((f) => f.id))).filter((p) => p.stallId === stall.id && (p.status === 'pending' || p.status === 'approved'));
      return { mine, linked };
    }),
  );
  if (!loaded) return;
  const { mine, linked } = loaded;
  if (!mine.length) {
    openSheet('הזמנה ליריד', html`<p>כדי להזמין דוכנים צריך יריד שפורסם.</p><a class="btn btn--main" href="/fair/new">יריד חדש</a>`);
    return;
  }
  const fairs = mine.filter((f) => !linked.some((p) => p.fairId === f.id));
  if (!fairs.length) {
    openSheet(`${stall.name} כבר בקשר איתך`, html`${linked.map((p) => html`<a class="card row" href="/request/${p.id}"><span class="flex-1"><span class="strong block">${p.fair.title}</span><span class="small muted">${whenWhere(p.fair)}</span></span>${chip(statusChip(p, 'producer'))}</a>`)}`);
    return;
  }
  const sheet = openSheet(
    `הזמנה ל${stall.name}`,
    html`
      <div class="flex flex-col gap-2" role="radiogroup" aria-label="לאיזה יריד">
        ${fairs.map((f, i) => html`<label class="choice"><input type="radio" name="fair" value="${f.id}" ${flag(i === 0, 'checked')}><span><span class="strong block">${f.title}</span><span class="small muted">${whenWhere(f)}</span></span></label>`)}
      </div>
      <label class="flex flex-col gap-1.5"><span class="label">כמה מילים <span class="hint">(לא חובה)</span></span><textarea class="field" name="note" maxlength="1000" placeholder="היי, נשמח שתהיו אצלנו"></textarea></label>
      <button type="button" class="btn btn--main" data-do="send">שליחת ההזמנה</button>`,
  );
  actions(sheet.el, {
    async send() {
      const fair = Number(checkedOf(sheet.el, 'fair')[0]);
      if (!fair) throw new UserError('צריך לבחור יריד.');
      await invite(fair, stall.id, valueOf(sheet.el, 'note'));
      sheet.close();
      toast('ההזמנה נשלחה');
      await refresh();
    },
  });
}
