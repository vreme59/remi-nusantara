const textureCache = new Map<string, string>();
const inflightCache = new Map<string, Promise<string>>();

function getTargetRasterDimensions(): { width: number; height: number } {
  if (typeof window === 'undefined') return { width: 160, height: 232 };
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  // Maksimal 200x290px agar super ringan di GPU HP mid-range (Mali-G57) namun tetap tajam
  const width = Math.min(200, Math.max(140, Math.round(100 * dpr)));
  const height = Math.min(290, Math.round(width * 1.45));
  return { width, height };
}

function loadSvgImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = url;
  });
}

async function rasterizeSvgToBlobUrl(url: string): Promise<string> {
  if (typeof document === 'undefined') return url;

  try {
    const img = await loadSvgImage(url);
    const { width, height } = getTargetRasterDimensions();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return url;

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const blob = await new Promise<Blob | null>((resolve) => {
      canvas.toBlob((b) => resolve(b), 'image/webp', 0.9);
    });

    if (!blob) {
      const pngBlob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((b) => resolve(b), 'image/png');
      });
      if (!pngBlob) return url;
      const objUrl = URL.createObjectURL(pngBlob);
      textureCache.set(url, objUrl);
      return objUrl;
    }

    const objUrl = URL.createObjectURL(blob);
    textureCache.set(url, objUrl);
    return objUrl;
  } catch {
    return url;
  }
}

/**
 * Mengambil URL tekstur bitmap yang sudah di-raster (jika tersedia),
 * atau fallback ke URL SVG asli jika belum selesai di-cache.
 */
export function getCachedCardTextureUrl(svgUrl: string): string {
  return textureCache.get(svgUrl) ?? svgUrl;
}

export function isTextureCached(svgUrl: string): boolean {
  return textureCache.has(svgUrl);
}

/**
 * Merasterisasi SVG ke tekstur PNG/WebP ringan sekali saja per aset.
 */
export function ensureCardTextureCached(svgUrl: string): Promise<string> {
  const existing = textureCache.get(svgUrl);
  if (existing) return Promise.resolve(existing);

  const pending = inflightCache.get(svgUrl);
  if (pending) return pending;

  const task = rasterizeSvgToBlobUrl(svgUrl).finally(() => {
    inflightCache.delete(svgUrl);
  });
  inflightCache.set(svgUrl, task);
  return task;
}
