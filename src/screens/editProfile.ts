import { loadSession, role } from '../api/session';
import { html } from '../lib/html';
import { type Screen, up } from '../nav';
import { actions } from '../ui/kit';
import { toast } from '../ui/toast';
import { mountProducerForm, mountStallForm, producerForm, stallForm } from './profileForms';

export async function editProfile(): Promise<Screen> {
  await loadSession(); // it may have been edited in another tab
  const stall = role() === 'stall';
  return {
    title: 'עריכת פרופיל',
    body: html`<header class="topbar"><a class="link link--plain justify-self-start" href="/profile" data-up>ביטול</a><h1>עריכת פרופיל</h1><span></span></header>${stall ? stallForm(true) : producerForm(true)}`,
    bar: html`<button type="button" class="btn btn--main w-full" data-do="save">שמירת השינויים</button>`,
    mount(root) {
      const form = stall ? mountStallForm(root) : mountProducerForm(root);
      actions(root, {
        async save() {
          await form.save();
          toast('הפרופיל נשמר');
          up('/profile');
        },
      });
    },
  };
}
