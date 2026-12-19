import { resizeImage } from '../lib/photos';
import { PHOTO_BUCKET, supabase, UserError } from '../lib/supabase';
import { session } from './session';

/** Shrinks a picture, stores it in the user's own folder and returns its public address. */
export async function uploadPhoto(file: File): Promise<string> {
  let blob: Blob;
  try {
    blob = await (await fetch(await resizeImage(file))).blob();
  } catch {
    throw new UserError('לא הצלחנו לקרוא את התמונה. נסו קובץ אחר.');
  }
  const path = `${session().userId}/${crypto.randomUUID()}.jpg`;
  // An hour: after a picture is deleted, copies of it that browsers keep do not live longer than that
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '3600' });
  if (error) {
    console.error(error);
    throw new UserError('העלאת התמונה נכשלה. נסו שוב.');
  }
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Deletes every picture this user ever uploaded. */
export async function removeMyPhotos(): Promise<void> {
  const bucket = supabase.storage.from(PHOTO_BUCKET);
  const folder = session().userId;
  for (;;) {
    const { data: files, error } = await bucket.list(folder, { limit: 1000 });
    if (!error && !files.length) return;
    const removed = error ? { data: null, error } : await bucket.remove(files.map((f) => `${folder}/${f.name}`));
    if (removed.data?.length) continue; // there may be more than one page of them
    console.error(removed.error);
    throw new UserError('מחיקת התמונות לא הושלמה, אז החשבון עוד קיים. נסו שוב.');
  }
}
