import { deleteAccount } from '../api/account';
import { myFairs } from '../api/fairs';
import { myParticipations } from '../api/participations';
import { role, saveProfile, session, signOut } from '../api/session';
import { PHOTO_CREDITS } from '../data/photoCredits';
import { fairIsLive } from '../domain/participations';
import type { Fair, Participation } from '../domain/types';
import { flag, html, on } from '../lib/html';
import { icon } from '../lib/icons';
import { iso } from '../lib/text';
import { refreshInbox, stopLive } from '../live';
import { go, refresh, type Screen } from '../nav';
import { actions, backLink, fairRow, showError } from '../ui/kit';
import { confirmSheet, forSheet, openSheet } from '../ui/sheet';
import { toast } from '../ui/toast';
import { ROLE_OPTIONS } from './onboarding';

const NOTES = { stall: 'רואים ירידים ומגישים בקשות', producer: 'בונים ירידים ומקבלים בקשות', both: 'מתג "דוכן | מפיק" בראש האפליקציה' };

/* ---------- deleting the account ---------- */
/** The stalls in a published fair have to hear from the producer first. */
function cancelFirst(fairs: readonly Fair[]): void {
  const one = fairs.length === 1;
  openSheet(
    `קודם מבטלים את ${one ? 'היריד' : 'הירידים'}`,
    html`<p class="prose">${one ? 'יש לך יריד שפורסם ועוד לא הסתיים. כשמבטלים אותו' : 'יש לך ירידים שפורסמו ועוד לא הסתיימו. כשמבטלים אותם'}, הדוכנים מקבלים הודעה. אחר כך אפשר למחוק את החשבון.</p>
      ${fairs.map((f) => fairRow(f, `/manage/${f.id}/page`, html`<span class="muted">${icon('chevronLeft')}</span>`))}`,
  );
}

/** `approved`: the fairs that have not happened yet and count on this stall. */
function confirmDelete(approved: readonly Participation[]): void {
  const one = approved.length === 1;
  const fairs = approved.map((p) => iso(`"${p.fair.title}"`)).join(', ');
  confirmSheet({
    title: 'מחיקת החשבון',
    text: [
      `יימחקו הפרופיל, התמונות, ${session().producer ? 'הירידים, ' : ''}הבקשות וההודעות. אי אפשר לשחזר אותם.`,
      approved.length > 0 && `ההשתתפות שלך ${one ? 'ביריד' : 'בירידים'} ${fairs} תתבטל, ו${one ? 'המפיק יקבל' : 'המפיקים יקבלו'} הודעה.`,
      approved.some((p) => p.payment !== 'unpaid') && 'אם מגיע לך החזר כספי, כדאי לסגור את זה עם המפיק קודם: אחרי המחיקה לא יהיו לך השיחה והטלפון שלו.',
    ]
      .filter(Boolean)
      .join('\n\n'),
    confirm: 'מחיקה לתמיד',
    tone: 'danger',
    act: async () => {
      await deleteAccount();
      stopLive();
      await go('/', true);
      toast('החשבון נמחק');
    },
  });
}

async function askToDelete(): Promise<void> {
  const { producer, stall } = session();
  const loaded = await forSheet(Promise.all([producer ? myFairs() : [], stall ? myParticipations() : []]));
  if (!loaded) return;
  const live = loaded[0].filter((f) => fairIsLive(f));
  if (live.length) cancelFirst(live);
  else confirmDelete(loaded[1].filter((p) => p.status === 'approved' && fairIsLive(p.fair)));
}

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
          </div>
          <button type="button" class="link link--danger self-start" data-do="remove">מחיקת החשבון</button></section>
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
        remove: askToDelete,
      });
    },
  };
}
