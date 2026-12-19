import { deleteAccount } from '../api/account';
import { myFairs } from '../api/fairs';
import { myParticipations } from '../api/participations';
import { role, saveProfile, session, signOut } from '../api/session';
import { PHOTO_CREDITS } from '../data/photoCredits';
import { fairIsLive } from '../domain/participations';
import type { Fair, Participation } from '../domain/types';
import { flag, html, on } from '../lib/html';
import { logo } from '../lib/icons';
import { iso } from '../lib/text';
import { refreshInbox, stopLive } from '../live';
import { go, refresh, type Screen } from '../nav';
import { actions, backLink, fairRow, showError } from '../ui/kit';
import { confirmSheet, forSheet, openSheet } from '../ui/sheet';
import { toast } from '../ui/toast';
import { ROLE_OPTIONS } from './onboarding';

/* ---------- deleting the account ---------- */
/** The stalls in a published fair have to hear from the producer first. */
function cancelFirst(fairs: readonly Fair[]): void {
  const one = fairs.length === 1;
  openSheet(
    `קודם מבטלים את ${one ? 'היריד' : 'הירידים'}`,
    html`<p class="prose">${one ? 'יש לך יריד שפורסם ועוד לא הסתיים. כשמבטלים אותו' : 'יש לך ירידים שפורסמו ועוד לא הסתיימו. כשמבטלים אותם'}, הדוכנים מקבלים הודעה. אחר כך אפשר למחוק את החשבון.</p>
      <div class="rows">${fairs.map((f) => fairRow(f, `/manage/${f.id}/page`))}</div>`,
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
      ${backLink('/profile', 'פרופיל')}
      <h1 class="title-l pt-3 pb-1">הגדרות</h1>
      <section class="group"><h2 class="title-s">התפקיד שלי</h2>
        <div class="rows" role="radiogroup" aria-label="התפקיד שלי">
          ${ROLE_OPTIONS.map((o) => html`<label class="check min-h-[3.25rem] heading"><input type="radio" name="role" value="${o.id}" ${flag(o.id === now, 'checked')}>${o.short}</label>`)}
        </div></section>
      <section class="group"><h2 class="title-s">חשבון</h2>
        <div class="rows">
          <div class="row">${logo('google')}<span class="min-w-0"><span class="heading block">מחובר עם גוגל</span><bdi class="small muted block truncate">${session().email}</bdi></span></div>
          <div class="flex flex-col items-start pt-1"><button type="button" class="link link--danger" data-do="leave">יציאה מהחשבון</button>
            <button type="button" class="link link--plain" data-do="remove">מחיקת החשבון</button></div>
        </div></section>
      <p class="hint pt-6">${PHOTO_CREDITS}</p>`,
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
