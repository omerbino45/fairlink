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
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000' });
  if (error) {
    console.error(error);
    throw new UserError('העלאת התמונה נכשלה. נסו שוב.');
  }
  return supabase.storage.from(PHOTO_BUCKET).getPublicUrl(path).data.publicUrl;
}
