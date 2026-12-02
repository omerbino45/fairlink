import { MAX_PHOTOS, PHOTO_MAX_SIDE, TINT_COLORS, type Tint } from '../data/constants';

const SAMPLE_CAPTIONS = ['הדוכן ביריד', 'המוצרים מקרוב', 'התצוגה על השולחן', 'פרט מהעבודה', 'מבקרים בדוכן'] as const;

interface SamplePhotoInput {
  tint: Tint;
  emoji: readonly [string, string];
  count: number;
}

/**
 * Draws illustrated example photos (SVG data URLs) for the sample stalls.
 * Real stalls use the photos their owners upload.
 */
export function samplePhotos({ tint, emoji, count }: SamplePhotoInput): string[] {
  const [c1, c2] = TINT_COLORS[tint];
  const n = Math.max(0, Math.min(count, MAX_PHOTOS));
  return Array.from({ length: n }, (_, i) => {
    const big = emoji[i % 2];
    const small = emoji[(i + 1) % 2];
    const flip = i % 2;
    const caption = SAMPLE_CAPTIONS[i] ?? '';
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600">` +
      `<defs><linearGradient id="g" x1="${flip}" y1="0" x2="${1 - flip}" y2="1">` +
      `<stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>` +
      `<rect width="800" height="600" fill="url(#g)"/>` +
      `<rect x="120" y="390" width="560" height="26" rx="13" fill="#ffffff" opacity=".55"/>` +
      `<text x="${330 + i * 25}" y="330" font-size="${190 - i * 12}" text-anchor="middle">${big}</text>` +
      `<text x="${540 - i * 20}" y="${250 + i * 18}" font-size="110" text-anchor="middle">${small}</text>` +
      `<rect x="250" y="490" width="300" height="56" rx="28" fill="#0f172a" opacity=".78"/>` +
      `<text x="400" y="528" font-size="28" font-family="Heebo, Arial, sans-serif" font-weight="700" ` +
      `fill="#ffffff" text-anchor="middle" direction="rtl">${caption}</text></svg>`;
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  });
}

/**
 * Splits newly picked files into the ones that still fit under the photo limit
 * and how many were left out.
 */
export function fitToPhotoLimit<T>(alreadyChosen: number, picked: readonly T[], limit = MAX_PHOTOS) {
  const room = Math.max(0, limit - alreadyChosen);
  const accepted = picked.slice(0, room);
  return { accepted, skipped: picked.length - accepted.length };
}

/** Scales an uploaded image down to PHOTO_MAX_SIDE and returns it as a JPEG data URL. Browser only. */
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
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg', 0.85));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read image "${file.name}"`));
    };
    img.src = url;
  });
}
