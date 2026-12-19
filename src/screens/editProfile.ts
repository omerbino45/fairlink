import { loadSession, role } from '../api/session';
import { html } from '../lib/html';
import { type Screen, up } from '../nav';
import { actions, backLink } from '../ui/kit';
import { toast } from '../ui/toast';
import { mountProducerForm, mountStallForm, producerForm, stallForm } from './profileForms';

export async function editProfile(): Promise<Screen> {
  await loadSession(); // it may have been edited in another tab
  const stall = role() === 'stall';
  return {
    title: 'עריכת פרופיל',
    body: html`<div class="flex flex-col gap-5">${backLink('/profile', 'ביטול')}<h1 class="title">עריכת פרופיל</h1>${stall ? stallForm(true) : producerForm(true)}</div>`,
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
