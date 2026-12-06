import { Card, CardBackTheme, CardStyleMode, NormalSuit, Rank } from '@shared/types';
import { RANK_LABELS, SUITS } from '@shared/validator';
import { ensureCardTextureCached, getCachedCardTextureUrl, isTextureCached } from './cardTextureCache';

export function getCardRawSvgUrl(card: Card, style: CardStyleMode): string {
  const folder = style === 'pro4' ? 'pro4' : 'classic';
  if (card.isJoker) {
    const jokerFile = card.id.includes('JKR-2') ? 'JKR2.svg' : 'JKR1.svg';
    return `/assets/cards/${folder}/${jokerFile}`;
  }
  const rankCode = RANK_LABELS[card.rank];
  return `/assets/cards/${folder}/${rankCode}${card.suit}.svg`;
}

export function getCardBackRawSvgUrl(theme: CardBackTheme): string {
  switch (theme) {
    case 'batik-blue':
      return '/assets/cards/backs/batik-blue.svg';
    case 'royal-black':
      return '/assets/cards/backs/royal-black.svg';
    case 'red-gold':
    default:
      return '/assets/cards/backs/red-gold.svg';
  }
}

export function getCardAssetUrl(card: Card, style: CardStyleMode): string {
  return getCachedCardTextureUrl(getCardRawSvgUrl(card, style));
}

export function getCardBackUrl(theme: CardBackTheme): string {
  return getCachedCardTextureUrl(getCardBackRawSvgUrl(theme));
}

export function getAllDeckAssetUrls(style: CardStyleMode): string[] {
  const folder = style === 'pro4' ? 'pro4' : 'classic';
  const urls: string[] = [];

  for (const suit of SUITS as readonly NormalSuit[]) {
    for (let r = 2 as Rank; r <= 14; r = (r + 1) as Rank) {
      urls.push(`/assets/cards/${folder}/${RANK_LABELS[r]}${suit}.svg`);
    }
  }
  urls.push(`/assets/cards/${folder}/JKR1.svg`);
  urls.push(`/assets/cards/${folder}/JKR2.svg`);
  urls.push('/assets/cards/backs/red-gold.svg');
  urls.push('/assets/cards/backs/batik-blue.svg');
  urls.push('/assets/cards/backs/royal-black.svg');
  return urls;
}

/**
 * Preload & Pre-Rasterize semua 54 kartu + 3 punggung kartu ke tekstur bitmap ringan (<200x290px).
 * Menggunakan antrean konkurensi terbatas agar tidak membuat frame drop saat startup.
 */
export async function preloadDeckAssets(
  style: CardStyleMode,
  onProgress?: (loaded: number, total: number) => void
): Promise<void> {
  const urls = getAllDeckAssetUrls(style);
  const total = urls.length;
  let loaded = 0;
  let idx = 0;

  const CONCURRENCY = 6;

  async function worker(): Promise<void> {
    while (idx < urls.length) {
      const url = urls[idx++];
      if (!isTextureCached(url)) {
        await ensureCardTextureCached(url);
      }
      loaded++;
      onProgress?.(loaded, total);
    }
  }

  await Promise.all(Array.from({ length: CONCURRENCY }, () => worker()));
}
