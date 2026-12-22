/*
 * Shrink a photo in the browser before it is uploaded: phone photos are several MB,
 * the server takes up to 700 KB (MAX_PHOTO_BYTES in backend/app/models/maintenance.py).
 * Draws the image on a canvas (browsers apply the EXIF rotation when decoding) and
 * re-encodes it as JPEG, lowering size/quality until it fits.
 */

export const MAX_PHOTO_BYTES = 700 * 1024;
const TARGET_BYTES = 600 * 1024; // leave headroom under the server limit
const STEPS = [
  { side: 1600, quality: 0.82 },
  { side: 1600, quality: 0.7 },
  { side: 1280, quality: 0.7 },
  { side: 1024, quality: 0.65 },
  { side: 800, quality: 0.6 },
];

function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('decode'));
    };
    img.src = url;
  });
}

const toBlob = (canvas, quality) =>
  new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));

/* Resolves to a JPEG Blob; rejects with Error('decode') if the browser can't read the file */
export async function compressImage(file) {
  const img = await loadImage(file);
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  let blob = null;
  for (const { side, quality } of STEPS) {
    const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    ctx.fillStyle = '#fff'; // transparent PNGs would turn black in JPEG
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    blob = await toBlob(canvas, quality);
    if (blob && blob.size <= TARGET_BYTES) return blob;
  }
  if (blob && blob.size <= MAX_PHOTO_BYTES) return blob;
  throw new Error('too-large');
}
