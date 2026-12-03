export const MAX_IMAGE_DIMENSION = 1440;
export const FALLBACK_IMAGE_DIMENSION = 1120;
export const TARGET_IMAGE_BYTES = 320 * 1024;
export const MAX_SERVER_IMAGE_BYTES = 900 * 1024;
export const MAX_RAW_UPLOAD_BYTES = 25 * 1024 * 1024;
export const IMAGE_QUALITY_STEPS = [0.86, 0.80, 0.74, 0.68] as const;

export interface ScaledDimensions {
  width: number;
  height: number;
}

export interface OptimizedPhotoResult {
  dataUrl: string;
  width: number;
  height: number;
  originalBytes: number;
  optimizedBytes: number;
  mimeType: 'image/webp' | 'image/jpeg';
  formatLabel: 'WebP' | 'JPEG';
}

export function calculateScaledDimensions(
  width: number,
  height: number,
  maxEdge = MAX_IMAGE_DIMENSION,
): ScaledDimensions {
  const safeW = Math.max(1, Math.round(width));
  const safeH = Math.max(1, Math.round(height));
  const longest = Math.max(safeW, safeH);
  if (longest <= maxEdge) {
    return { width: safeW, height: safeH };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}

export function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx === -1) return 0;
  const header = dataUrl.slice(0, commaIdx).toLowerCase();
  const payload = dataUrl.slice(commaIdx + 1).trim();
  if (!payload) return 0;
  if (!header.includes(';base64')) {
    return payload.length;
  }
  let padding = 0;
  if (payload.endsWith('==')) padding = 2;
  else if (payload.endsWith('=')) padding = 1;
  return Math.max(0, Math.floor((payload.length * 3) / 4) - padding);
}

export function formatBytesCompact(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

const ALLOWED_ASSET_PATH_RE = /^\/src\/assets\/[a-zA-Z0-9._/-]+$/;
const ALLOWED_DATA_IMAGE_RE = /^data:image\/(webp|jpeg|png);base64,([A-Za-z0-9+/=]+)$/;

export function validateImageDataUrl(
  rawUrl: string,
  maxBytes = MAX_SERVER_IMAGE_BYTES,
): { valid: boolean; error?: string; mimeType?: string; bytes?: number } {
  const clean = rawUrl.trim();
  if (!clean) {
    return { valid: false, error: 'Selecciona o toma una foto primero.' };
  }
  if (ALLOWED_ASSET_PATH_RE.test(clean)) {
    return { valid: true, mimeType: 'asset', bytes: 0 };
  }
  const match = ALLOWED_DATA_IMAGE_RE.exec(clean);
  if (!match) {
    return {
      valid: false,
      error: 'Formato no permitido. Solo se aceptan imágenes JPG, PNG o WebP.',
    };
  }
  const bytes = estimateDataUrlBytes(clean);
  if (bytes <= 0) {
    return { valid: false, error: 'La imagen está vacía o dañada.' };
  }
  if (bytes > maxBytes) {
    return {
      valid: false,
      error: `La imagen optimizada supera el máximo de ${Math.round(maxBytes / 1024)} KB.`,
    };
  }
  return {
    valid: true,
    mimeType: `image/${match[1]}`,
    bytes,
  };
}

async function decodeImageSource(
  file: File,
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback to HTMLImageElement below
    }
  }

  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        resolve({
          width: img.naturalWidth || img.width,
          height: img.naturalHeight || img.height,
          draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
          cleanup: () => {},
        });
      };
      img.onerror = () => reject(new Error('No se pudo leer la imagen seleccionada.'));
      img.src = reader.result as string;
    };
    reader.onerror = () => reject(new Error('Error al cargar el archivo desde el dispositivo.'));
    reader.readAsDataURL(file);
  });
}

function encodeCanvasAdaptive(
  canvas: HTMLCanvasElement,
  targetBytes: number,
): { dataUrl: string; mimeType: 'image/webp' | 'image/jpeg'; bytes: number } {
  // Check actual browser WebP encoder support
  const probeWebp = canvas.toDataURL('image/webp', IMAGE_QUALITY_STEPS[0]);
  const supportsWebp = probeWebp.startsWith('data:image/webp');
  const mimeType: 'image/webp' | 'image/jpeg' = supportsWebp ? 'image/webp' : 'image/jpeg';

  let bestUrl = supportsWebp ? probeWebp : canvas.toDataURL('image/jpeg', IMAGE_QUALITY_STEPS[0]);
  let bestBytes = estimateDataUrlBytes(bestUrl);

  if (bestBytes <= targetBytes) {
    return { dataUrl: bestUrl, mimeType, bytes: bestBytes };
  }

  for (let i = 1; i < IMAGE_QUALITY_STEPS.length; i++) {
    const candidate = canvas.toDataURL(mimeType, IMAGE_QUALITY_STEPS[i]);
    const candidateBytes = estimateDataUrlBytes(candidate);
    bestUrl = candidate;
    bestBytes = candidateBytes;
    if (candidateBytes <= targetBytes) {
      break;
    }
  }

  return { dataUrl: bestUrl, mimeType, bytes: bestBytes };
}

export async function optimizePhotoFile(file: File): Promise<OptimizedPhotoResult> {
  if (!file.type.startsWith('image/')) {
    throw new Error('El archivo seleccionado no es una imagen válida.');
  }
  if (file.size > MAX_RAW_UPLOAD_BYTES) {
    throw new Error('La foto original es demasiado pesada (máximo 25 MB).');
  }

  const decoded = await decodeImageSource(file);
  try {
    let dims = calculateScaledDimensions(decoded.width, decoded.height, MAX_IMAGE_DIMENSION);
    const canvas = document.createElement('canvas');
    canvas.width = dims.width;
    canvas.height = dims.height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Tu navegador no pudo preparar la optimización de imagen.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    decoded.draw(ctx, dims.width, dims.height);

    let encoded = encodeCanvasAdaptive(canvas, TARGET_IMAGE_BYTES);

    // If image still exceeds safe server threshold after quality steps, gently scale to 1120px
    if (encoded.bytes > MAX_SERVER_IMAGE_BYTES - 120 * 1024) {
      dims = calculateScaledDimensions(decoded.width, decoded.height, FALLBACK_IMAGE_DIMENSION);
      canvas.width = dims.width;
      canvas.height = dims.height;
      const retryCtx = canvas.getContext('2d');
      if (retryCtx) {
        retryCtx.imageSmoothingEnabled = true;
        retryCtx.imageSmoothingQuality = 'high';
        decoded.draw(retryCtx, dims.width, dims.height);
        encoded = encodeCanvasAdaptive(canvas, TARGET_IMAGE_BYTES);
      }
    }

    return {
      dataUrl: encoded.dataUrl,
      width: dims.width,
      height: dims.height,
      originalBytes: file.size,
      optimizedBytes: encoded.bytes,
      mimeType: encoded.mimeType,
      formatLabel: encoded.mimeType === 'image/webp' ? 'WebP' : 'JPEG',
    };
  } finally {
    decoded.cleanup();
  }
}
