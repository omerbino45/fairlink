import { MAX_PHOTOS, PHOTO_MAX_SIDE } from '../data/constants';

/**
 * Splits newly picked files into the ones that still fit under the photo limit
 * and how many were left out.
 */
export function fitToPhotoLimit<T>(alreadyChosen: number, picked: readonly T[], limit = MAX_PHOTOS) {
  const room = Math.max(0, limit - alreadyChosen);
  const accepted = picked.slice(0, room);
  return { accepted, skipped: picked.length - accepted.length };
}

/** Scales an uploaded image down to PHOTO_MAX_SIDE and compresses it to a JPEG data URL (typically 150–300 KB). Browser only. */
export function resizeImage(file: File, maxSide = PHOTO_MAX_SIDE): Promise<string> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(img.naturalWidth * scale);
      canvas.height = Math.round(img.naturalHeight * scale);
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Canvas is not available'));
        return;
      }
      ctx.fillStyle = 'white'; // JPEG has no transparency, and a transparent logo would turn black
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read image "${file.name}"`));
    };
    img.src = url;
  });
}
