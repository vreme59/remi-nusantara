import { Card, DEFAULT_RULE_SETTINGS, GameRuleSettings } from './types';
import {
  findBestGrouping,
  getCardPoints,
  getSameTrackRankDiff,
  isValidClosingCard,
  sortHandBySuit,
} from './validator';

export function buildInitialGroups(cards: readonly Card[]): Card[][] {
  return sortHandBySuit(cards);
}

export function scoreBotHand13(
  cards13: readonly Card[],
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): number {
  const { groups, evaluation } = findBestGrouping(cards13, settings);
  if (evaluation.canDeclare) return 2000000 + evaluation.pure3Count * 50;

  let score = (80 - evaluation.deadwoodPoints) * 18;
  if (evaluation.hasPure4) score += 1600;
  if (evaluation.hasPure3) score += 1100;
  score += evaluation.total3Count * 380;

  // Hitung potensi sinergi di kartu sisa (prioritas membentuk 4 Dasar Murni & 3 Dasar Murni!)
  const deadwood: Card[] = [];
  groups.forEach((g, idx) => {
    if (!evaluation.groupEvals[idx].valid) deadwood.push(...g);
  });

  for (let i = 0; i < deadwood.length; i++) {
    const a = deadwood[i];
    if (a.isJoker) {
      score += 220;
      continue;
    }
    score -= getCardPoints(a) * 1.3;

    for (let j = i + 1; j < deadwood.length; j++) {
      const b = deadwood[j];
      if (b.isJoker) continue;

      // Tetangga di simbol & jalur yang SAMA:
      // Untuk 3 Dasar: hanya jalur A..10 dan J..K (Q-K-A tidak dihitung sebagai kandidat 3 Dasar!)
      const sameTrack3Diff = getSameTrackRankDiff(a.rank, b.rank, true);
      const sameTrack4Diff = getSameTrackRankDiff(a.rank, b.rank, false);
      if (a.suit === b.suit && sameTrack3Diff !== null) {
        if (sameTrack3Diff === 1) score += 52;
        else if (sameTrack3Diff === 2) score += 26;
      } else if (a.suit === b.suit && sameTrack4Diff === 1) {
        // K + A simbol sama hanya bermanfaat untuk melengkapi 4 Dasar J-Q-K-A
        score += 10;
      } else {
        // Pasangan angka sama (untuk Set; urutan beda simbol dilarang!)
        if (settings.allowSets && a.rank === b.rank) score += 20;
      }
    }
  }

  return score;
}

function countFreeClosingCards(
  cards: readonly Card[],
  settings: GameRuleSettings
): number {
  const { groups, evaluation } = findBestGrouping(cards, settings);
  let count = 0;
  groups.forEach((g, idx) => {
    if (!evaluation.groupEvals[idx].valid) {
      for (const c of g) {
        if (isValidClosingCard(c)) count++;
      }
    }
  });
  return count;
}

export function decideBotDraw(
  botCards: readonly Card[],
  topDiscard: Card | null,
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): 'discard' | 'deck' {
  if (!topDiscard) return 'deck';
  const baseScore = scoreBotHand13(botCards, settings);
  const hasFreeCloser = countFreeClosingCards(botCards, settings) > 0;
  const sim14 = [...botCards, topDiscard];
  let bestAfterTake = -1e9;
  let canWinImmediately = false;

  for (let i = 0; i < sim14.length - 1; i++) {
    const sub13 = sim14.filter((_, idx) => idx !== i);
    const sc = scoreBotHand13(sub13, settings);
    if (sc >= 2000000 && isValidClosingCard(sim14[i])) {
      canWinImmediately = true;
    }
    if (sc > bestAfterTake) bestAfterTake = sc;
  }

  // Bonus bila Buangan teratas adalah As / Joker dan Bot belum punya kartu penutup cadangan
  const closerBonus = !hasFreeCloser && isValidClosingCard(topDiscard) ? 240 : 0;

  if (
    canWinImmediately ||
    bestAfterTake >= 2000000 ||
    topDiscard.isJoker ||
    bestAfterTake + closerBonus > baseScore + 65
  ) {
    return 'discard';
  }
  return 'deck';
}

export interface BotDiscardDecision {
  cardIndex: number;
  card: Card;
  canWin: boolean;
}

export function decideBotDiscard(
  botCards14: readonly Card[],
  justTakenId: string | null,
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): BotDiscardDecision {
  let bestIdx = 0;
  let bestScore = -1e9;
  let canBotWin = false;

  for (let i = 0; i < botCards14.length; i++) {
    const cand = botCards14[i];
    // Aturan anti-stall juga berlaku untuk Bot
    if (justTakenId && cand.id === justTakenId) continue;

    const rem13 = botCards14.filter((_, idx) => idx !== i);
    let sc = scoreBotHand13(rem13, settings);
    const is13ValidWin = sc >= 2000000;
    const isClosing = isValidClosingCard(cand);

    // WAJIB: Menutup & menang HANYA sah jika kartu penutup (cand) adalah As atau Joker!
    if (is13ValidWin && isClosing) {
      sc = 5000000;
      canBotWin = true;
      bestScore = sc;
      bestIdx = i;
      break;
    }

    // Jika belum bisa menang: Joker DILARANG dibuang ke tumpukan buangan!
    if (cand.isJoker) {
      continue;
    }
    if (cand.rank === 14) {
      const remFreeClosers = countFreeClosingCards(rem13, settings);
      sc -= remFreeClosers === 0 ? 3000 : 450;
    }

    if (sc > bestScore) {
      bestScore = sc;
      bestIdx = i;
    }
  }

  // Pengaman jika loop tidak sempat memilih non-joker (mis. hanya ada justTakenId + Joker)
  if (!canBotWin && botCards14[bestIdx]?.isJoker) {
    const safeIdx = botCards14.findIndex(
      (c) => !c.isJoker && (!justTakenId || c.id !== justTakenId)
    );
    if (safeIdx !== -1) bestIdx = safeIdx;
  }

  return {
    cardIndex: bestIdx,
    card: botCards14[bestIdx],
    canWin: canBotWin,
  };
}
