import React from 'react';
import { Card, CardBackTheme, CardStyleMode } from '@shared/types';
import { RANK_LABELS, SUIT_META } from '@shared/validator';
import { getCardAssetUrl, getCardBackUrl } from '../utils/cardAssets';

export interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  cardStyle?: CardStyleMode;
  cardBack?: CardBackTheme;
  jumboOverlay?: boolean;
  lowPerfMode?: boolean;
  isSelected?: boolean;
  isNewlyDrawn?: boolean;
  isAntiStallLocked?: boolean;
  className?: string;
  style?: React.CSSProperties;
  onPointerDown?: (e: React.PointerEvent<HTMLDivElement>) => void;
  onClick?: (e: React.MouseEvent<HTMLDivElement>) => void;
  dataCardId?: string;
}

export const PlayingCard: React.FC<PlayingCardProps> = React.memo(
  ({
    card,
    faceDown = false,
    cardStyle = 'pro4',
    cardBack = 'batik-blue',
    jumboOverlay = false,
    lowPerfMode = false,
    isSelected = false,
    isNewlyDrawn = false,
    isAntiStallLocked = false,
    className = '',
    style,
    onPointerDown,
    onClick,
    dataCardId,
  }) => {
    const src =
      faceDown || !card ? getCardBackUrl(cardBack) : getCardAssetUrl(card, cardStyle);

    const suitMeta = card ? SUIT_META[card.suit] : null;
    const rankLabel = card ? RANK_LABELS[card.rank] : '';
    const cornerColor =
      card && suitMeta
        ? cardStyle === 'pro4'
          ? suitMeta.proColorClass
          : suitMeta.colorClass
        : '';

    const shadowClass = isSelected
      ? '-translate-y-3.5 sm:-translate-y-4 scale-[1.04] ring-2 ring-amber-400 shadow-[0_6px_14px_rgba(0,0,0,0.5)] z-30'
      : lowPerfMode
      ? 'border border-slate-400/80 shadow-[0_1px_3px_rgba(0,0,0,0.32)]'
      : 'border border-slate-300/90 shadow-[0_2px_6px_rgba(0,0,0,0.38)]';

    return (
      <div
        data-card-id={dataCardId ?? card?.id}
        onPointerDown={onPointerDown}
        onClick={onClick}
        style={style}
        className={[
          'card-contain relative select-none rounded-[9px] sm:rounded-[11px] overflow-hidden shrink-0 transition-transform duration-150',
          faceDown ? 'bg-slate-900' : 'bg-white',
          shadowClass,
          isNewlyDrawn ? 'ring-2 ring-emerald-400' : '',
          className,
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <img
          src={src}
          alt={faceDown || !card ? 'Punggung Kartu' : `${rankLabel} ${card.suit}`}
          draggable={false}
          decoding="async"
          className="w-full h-full object-fill pointer-events-none block"
        />

        {/* Optional Jumbo Readability Badge for Classic Mode when tightly overlapped */}
        {!faceDown && card && !card.isJoker && jumboOverlay && (
          <div
            className={[
              'absolute top-0.5 left-0.5 px-1 py-0.5 rounded bg-white/95 border border-slate-200/90 flex flex-col items-center leading-none pointer-events-none',
              cornerColor,
            ].join(' ')}
          >
            <span className="text-[11px] sm:text-xs font-black tracking-tighter leading-none">
              {rankLabel}
            </span>
            <span className="text-[10px] sm:text-[11px] leading-none">{suitMeta?.symbol}</span>
          </div>
        )}

        {/* Anti-stall visual badge on a card just taken from discard */}
        {!faceDown && isAntiStallLocked && (
          <div
            title="Baru diambil dari Buangan (tidak boleh langsung dibuang balik)"
            className="absolute bottom-1 right-1 px-1 py-0.5 rounded bg-amber-400 text-slate-950 text-[8px] font-black leading-none pointer-events-none"
          >
            BARU
          </div>
        )}
      </div>
    );
  }
);

PlayingCard.displayName = 'PlayingCard';
