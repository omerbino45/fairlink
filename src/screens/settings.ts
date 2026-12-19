import { role, saveProfile, session, signOut } from '../api/session';
import { PHOTO_CREDITS } from '../data/photoCredits';
import { flag, html, on } from '../lib/html';
import { refreshInbox, stopLive } from '../live';
import { go, refresh, type Screen } from '../nav';
import { actions, backLink, showError } from '../ui/kit';
import { toast } from '../ui/toast';
import { ROLE_OPTIONS } from './onboarding';

const NOTES = { stall: 'רואים ירידים ומגישים בקשות', producer: 'בונים ירידים ומקבלים בקשות', both: 'מתג "דוכן | מפיק" בראש האפליקציה' };

export async function settings(): Promise<Screen> {
  const p = session().profile!;
  const now = p.isStall && p.isProducer ? 'both' : p.isStall ? 'stall' : 'producer';
  return {
    title: 'הגדרות',
    tab: 'me',
    body: html`
      <div class="flex flex-col gap-5">
        ${backLink('/profile')}
        <h1 class="title">הגדרות</h1>
        <section class="flex flex-col gap-2"><h2 class="over">התפקיד שלי</h2>
          <div class="card rows" role="radiogroup" aria-label="התפקיד שלי">
            ${ROLE_OPTIONS.map((o) => html`<label class="row cursor-pointer"><input type="radio" name="role" value="${o.id}" ${flag(o.id === now, 'checked')}><span><span class="strong block">${o.short}</span><span class="small muted">${NOTES[o.id]}</span></span></label>`)}
          </div></section>
        <section class="flex flex-col gap-2"><h2 class="over">חשבון</h2>
          <div class="card rows">
            <div class="row"><span class="min-w-0"><span class="strong block">מחובר עם גוגל</span><bdi class="small muted block truncate">${session().email}</bdi></span></div>
            <button type="button" class="row link--danger strong" data-do="leave">יציאה מהחשבון</button>
          </div></section>
        <p class="hint">את פרטי העסק, האזורים והתמונות משנים ב"עריכת פרופיל".</p>
        <p class="hint">${PHOTO_CREDITS}</p>
      </div>`,
    mount(root) {
      on(root, 'change', '[name=role]', (el) => {
        const next = (el as HTMLInputElement).value;
        const roles = { isStall: next !== 'producer', isProducer: next !== 'stall', activeRole: next === 'both' ? role() : (next as 'stall' | 'producer') };
        saveProfile(roles)
          .then(() => (toast('התפקיד עודכן'), refreshInbox()))
          .then(refresh)
          .catch((error) => (showError(error), refresh())); // back to the role that is really set
      });
      actions(root, {
        async leave() {
          stopLive();
          await signOut();
          await go('/', true);
        },
      });
    },
  };
}
