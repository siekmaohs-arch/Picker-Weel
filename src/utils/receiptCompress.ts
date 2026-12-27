export const MAX_RECEIPT_DATA_URL_LENGTH = 80000;

export function isValidReceiptDataUrl(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_RECEIPT_DATA_URL_LENGTH &&
    /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(value)
  );
}

/**
 * Compresses a camera photo or screenshot into a small JPEG data URL
 * so it can be previewed cleanly by Admin inside Firestore without bloating storage.
 */
export async function compressReceiptImage(file: File): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('NOT_IMAGE');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('READ_FAILED'));
    };
    reader.onerror = () => reject(new Error('READ_FAILED'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('DECODE_FAILED'));
    el.src = rawDataUrl;
  });

  const attemptSizes = [520, 420, 340, 260];
  const attemptQualities = [0.68, 0.56, 0.45, 0.35];

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('CANVAS_UNAVAILABLE');
  }

  for (let i = 0; i < attemptSizes.length; i++) {
    const maxDim = attemptSizes[i];
    const quality = attemptQualities[i];
    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round((img.width || 1) * scale));
    const targetH = Math.max(1, Math.round((img.height || 1) * scale));

    canvas.width = targetW;
    canvas.height = targetH;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const compressed = canvas.toDataURL('image/jpeg', quality);
    if (compressed.length <= MAX_RECEIPT_DATA_URL_LENGTH) {
      return compressed;
    }
  }

  throw new Error('IMAGE_TOO_LARGE');
}
