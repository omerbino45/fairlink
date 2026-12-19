import { signInWithGoogle } from '../api/session';
import { html } from '../lib/html';
import { logo } from '../lib/icons';
import { supabase } from '../lib/supabase';
import type { Screen } from '../nav';
import { actions, WORDMARK } from '../ui/kit';

export async function login(): Promise<Screen> {
  return {
    title: 'כניסה',
    body: html`
      <header class="hero hero--login"><h1>${WORDMARK}</h1></header>
      <div class="flex flex-col gap-6 pt-7">
        <p class="title">מחברים בין בעלי דוכנים למפיקי ירידים</p>
        <button type="button" class="btn" data-do="google">${logo('google')}התחברות עם גוגל</button>
        ${import.meta.env.DEV &&
        html`<form class="panel flex flex-col gap-2" data-dev>
          <p class="hint">כניסה לפיתוח בלבד. לא קיימת באתר.</p>
          <div class="flex gap-2"><input class="field" name="email" aria-label="משתמש לבדיקה" placeholder="stall / producer / both" dir="ltr"><button class="btn shrink-0">כניסה</button></div>
        </form>`}
      </div>`,
    mount(root) {
      actions(root, { google: signInWithGoogle });
      if (import.meta.env.DEV)
        root.querySelector('[data-dev]')?.addEventListener('submit', async (e) => {
          e.preventDefault();
          const name = root.querySelector<HTMLInputElement>('[name=email]')!.value.trim() || 'stall';
          const account = { email: `${name}@example.com`, password: 'local-test-only' };
          const { error } = await supabase.auth.signInWithPassword(account);
          if (error) await supabase.auth.signUp(account);
        });
    },
  };
}
