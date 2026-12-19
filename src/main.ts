import './theme/index.css';
import { enter, startApp } from './app';
import { find } from './lib/html';
import { supabase } from './lib/supabase';
import { stopLive } from './live';

void startApp(find(document, '#app'));

// Signing in or out, here or in another tab
let user: string | null | undefined;
supabase.auth.onAuthStateChange((event, session) => {
  const next = session?.user.id ?? null;
  if (event === 'INITIAL_SESSION') user = next;
  if (user === undefined || next === user) return;
  user = next;
  if (!next) stopLive();
  // Supabase asks not to call it from inside this callback
  setTimeout(() => void enter(), 0);
});
