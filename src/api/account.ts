/** Deleting the account. What may be deleted, and what the other side is told, is decided in supabase/migrations. */
import { act, supabase, take } from '../lib/supabase';
import { removeMyPhotos } from './photos';
import { signOut } from './session';

/** The pictures go before the account, because only their owner may delete them. If one is left, the account stays too. */
export async function deleteAccount(): Promise<void> {
  await act(supabase.rpc('check_delete_account'));
  await removeMyPhotos();
  await take(supabase.rpc('delete_account'));
  await signOut();
}
