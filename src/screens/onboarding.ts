import { role, saveProfile, session, signOut } from '../api/session';
import type { Role } from '../domain/types';
import { html } from '../lib/html';
import type { Screen } from '../nav';
import { refresh, reload } from '../nav';
import { refreshInbox } from '../live';
import { actions } from '../ui/kit';
import { openSheet } from '../ui/sheet';
import { mountProducerForm, mountStallForm, producerForm, stallForm } from './profileForms';

export const ROLE_OPTIONS = [
  { id: 'stall', title: 'יש לי דוכן', short: 'דוכן', text: 'מוצאים ירידים ומגישים בקשה בלחיצה' },
  { id: 'producer', title: 'אני מפיק/ה ירידים', short: 'מפיק', text: 'בונים עמוד ליריד ומקבלים בקשות מדוכנים' },
  { id: 'both', title: 'גם וגם', short: 'גם וגם', text: 'עוברים בין התפקידים בלחיצה' },
] as const;

async function leave() {
  await signOut();
  await reload();
}

export async function chooseRole(): Promise<Screen> {
  const choose = (both: boolean, first: Role) =>
    saveProfile({ isStall: both || first === 'stall', isProducer: both || first === 'producer', activeRole: first }).then(reload);
  return {
    title: 'מה מביא אותך לכאן?',
    body: html`
      <div class="flex flex-col gap-4 pt-8">
        <h1 class="title">מה מביא אותך לכאן?</h1>
        ${ROLE_OPTIONS.map((o) => html`<button type="button" class="card card--pad" data-do="${o.id}"><span class="title-s block">${o.title}</span><span class="muted">${o.text}</span></button>`)}
        <p class="hint">אפשר לשנות אחר כך בהגדרות.</p>
        <button type="button" class="link self-start" data-do="leave">יציאה מהחשבון</button>
      </div>`,
    mount(root) {
      actions(root, {
        stall: () => choose(false, 'stall'),
        producer: () => choose(false, 'producer'),
        both() {
          const sheet = openSheet('במה מתחילים?', html`<p class="muted">את הפרופיל השני ממלאים בפעם הראשונה שעוברים אליו.</p>
            <button type="button" class="btn btn--main" data-do="stall">מהדוכן שלי</button>
            <button type="button" class="btn btn--line" data-do="producer">מהירידים שאני מפיק/ה</button>`);
          const start = (first: Role) => choose(true, first).then(sheet.close);
          actions(sheet.el, { stall: () => start('stall'), producer: () => start('producer') });
        },
        leave,
      });
    },
  };
}

/** The required fields of the side the user is on, when that profile does not exist yet. */
export async function firstProfile(): Promise<Screen> {
  const stall = role() === 'stall';
  const both = session().profile!.isStall && session().profile!.isProducer;
  return {
    title: stall ? 'הדוכן שלי' : 'ההפקה שלי',
    body: html`
      <div class="flex flex-col gap-5">
        <div><h1 class="title">${stall ? 'כמה פרטים על הדוכן' : 'כמה פרטים על ההפקה'}</h1><p class="muted">רק מה שחייבים. את השאר אפשר להשלים אחר כך.</p></div>
        ${stall ? stallForm(false) : producerForm(false)}
        ${both && (stall ? session().producer : session().stall)
          ? html`<button type="button" class="link self-start" data-do="switch">חזרה לצד ה${stall ? 'מפיק' : 'דוכן'}</button>`
          : html`<button type="button" class="link self-start" data-do="role">שינוי תפקיד</button>`}
      </div>`,
    bar: html`<button type="button" class="btn btn--main w-full" data-do="save">יאללה, מתחילים</button>`,
    mount(root) {
      const form = stall ? mountStallForm(root) : mountProducerForm(root);
      actions(root, {
        save: () => form.save().then(refreshInbox).then(reload), // from here on the app also listens for news
        switch: () => saveProfile({ ...session().profile!, activeRole: stall ? 'producer' : 'stall' }).then(refreshInbox).then(reload),
        role() {
          session().profile = null; // asks again; the choice is written over the old one
          return refresh();
        },
      });
    },
  };
}
