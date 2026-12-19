import { signInWithGoogle } from '../api/session';
import { html } from '../lib/html';
import { supabase } from '../lib/supabase';
import type { Screen } from '../nav';
import { actions, coverArt } from '../ui/kit';

const GOOGLE = html`<svg class="icon" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.500c3.500 0 6.700 1.200 9.200 3.600l6.900-6.900C35.900 2.400 30.500 0 24 0 14.600 0 6.500 5.400 2.600 13.200l8 6.200C12.400 13.700 17.700 9.500 24 9.500z"/><path fill="#4285F4" d="M47 24.600c0-1.600-.200-3.100-.400-4.600H24v9h12.900c-.600 3-2.200 5.500-4.800 7.200l7.700 6C44.400 38 47 31.900 47 24.600z"/><path fill="#FBBC05" d="M10.500 28.600A14.500 14.500 0 0 1 9.800 24c0-1.600.300-3.100.800-4.600l-8-6.200A24 24 0 0 0 0 24c0 3.900.900 7.500 2.600 10.800z"/><path fill="#34A853" d="M24 48c6.500 0 11.900-2.100 15.900-5.800l-7.700-6c-2.200 1.400-4.900 2.300-8.200 2.300-6.300 0-11.600-4.200-13.500-9.900l-8 6.200C6.500 42.600 14.600 48 24 48z"/></svg>`;

export async function login(): Promise<Screen> {
  return {
    title: 'כניסה',
    body: html`
      <div class="min-h-[88dvh] flex flex-col justify-center gap-8">
        <div class="cover cover--login">${coverArt}</div>
        <div class="flex flex-col gap-2 text-center">
          <h1 class="title">FairLink</h1>
          <p class="muted">דוכנים מוצאים ירידים. מפיקים מוצאים דוכנים.</p>
        </div>
        <div class="flex flex-col gap-3">
          <button type="button" class="btn btn--line" data-do="google">${GOOGLE}התחברות עם גוגל</button>
          <p class="hint text-center">גוגל משמשת רק לכניסה. את הפרופיל ממלאים לבד.</p>
        </div>
        ${import.meta.env.DEV &&
        html`<form class="panel flex flex-col gap-2" data-dev>
          <p class="hint">כניסה לפיתוח בלבד. לא קיימת באתר.</p>
          <div class="flex gap-2"><input class="field" name="email" aria-label="משתמש לבדיקה" placeholder="stall / producer / both" dir="ltr"><button class="btn btn--quiet btn--s">כניסה</button></div>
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
