import { describe, expect, it } from 'vitest';
import { Card, DEFAULT_RULE_SETTINGS, NormalSuit, Rank } from '../types';
import { decideBotDiscard, decideBotDraw, scoreBotHand13 } from '../botAI';

function mk(suit: NormalSuit, rank: Rank, idSuffix = '1'): Card {
  return {
    id: `bot-${suit}-${rank}-${idSuffix}`,
    suit,
    rank,
    isJoker: false,
  };
}

describe('Bot AI logic', () => {
  it('enforces anti-stall: never discards justTakenId even if it would otherwise pick it', () => {
    const taken = mk('S', 10, 'taken');
    const hand14 = [
      mk('C', 2),
      mk('C', 3),
      mk('C', 4),
      mk('C', 5),
      mk('D', 6),
      mk('D', 7),
      mk('D', 8),
      mk('S', 7),
      mk('H', 7),
      mk('C', 7),
      mk('H', 2),
      mk('D', 3),
      mk('S', 4),
      taken,
    ];
    // Even if discarding `taken` makes a winning 13-card hand, Bot MUST NOT discard `taken`!
    const decision = decideBotDiscard(hand14, taken.id, DEFAULT_RULE_SETTINGS);
    expect(decision.card.id).not.toBe(taken.id);
    expect(decision.canWin).toBe(false);
  });

  it('takes discard card if it completes a winning 13-card hand (with another discard)', () => {
    const botHand13 = [
      mk('C', 2),
      mk('C', 3),
      mk('C', 4),
      mk('C', 5),
      mk('D', 6),
      mk('D', 7),
      mk('D', 8),
      mk('S', 7),
      mk('H', 7),
      mk('C', 7),
      mk('H', 2),
      mk('D', 3),
      mk('S', 9), // deadwood to throw away
    ];
    const topDiscard = mk('C', 4, 'top'); // Wait: H2 D3 + C4 makes mixed seq!
    const choice = decideBotDraw(botHand13, topDiscard, DEFAULT_RULE_SETTINGS);
    expect(choice).toBe('discard');
  });

  it('recognizes Dual-Track Ace (A-2-3) synergy and winning declaration', () => {
    const handWithAce2Pair = [
      mk('H', 14),
      mk('H', 2),
      mk('S', 5),
      mk('D', 8),
      mk('C', 10),
    ];
    const handWithoutAce2Pair = [
      mk('H', 14),
      mk('C', 2),
      mk('S', 5),
      mk('D', 8),
      mk('C', 10),
    ];
    expect(scoreBotHand13(handWithAce2Pair, DEFAULT_RULE_SETTINGS)).toBeGreaterThan(
      scoreBotHand13(handWithoutAce2Pair, DEFAULT_RULE_SETTINGS)
    );

    const winning14 = [
      mk('S', 6),
      mk('S', 7),
      mk('S', 8),
      mk('S', 9),
      mk('H', 11),
      mk('C', 11),
      mk('D', 11),
      mk('H', 14),
      mk('H', 2),
      mk('H', 3),
      mk('C', 5),
      mk('C', 6),
      mk('C', 7),
      mk('S', 14, 'finisher'),
    ];
    const decision = decideBotDiscard(winning14, null, {
      ...DEFAULT_RULE_SETTINGS,
      allowMixedSuitSeq: false,
    });
    expect(decision.canWin).toBe(true);
    expect(decision.card.id).toBe('bot-S-14-finisher');
  });

  it('does not draw A♠ to form Q-K-A (invalid 3 Dasar), but draws A♠ to complete J-Q-K-A (4 Dasar)', () => {
    const handWithQKOnlyAndCloser = [
      mk('C', 2),
      mk('C', 3),
      mk('C', 4),
      mk('C', 5),
      mk('D', 6),
      mk('D', 7),
      mk('D', 8),
      mk('S', 12),
      mk('S', 13),
      mk('H', 4),
      mk('D', 9),
      mk('C', 9),
      mk('D', 14, 'free-closer'),
    ];
    expect(decideBotDraw(handWithQKOnlyAndCloser, mk('S', 14, 'ace'), DEFAULT_RULE_SETTINGS)).toBe(
      'deck'
    );

    const handWithJQK = [
      mk('S', 11),
      mk('S', 12),
      mk('S', 13),
      mk('D', 6),
      mk('D', 7),
      mk('D', 8),
      mk('H', 4),
      mk('H', 5),
      mk('H', 6),
      mk('C', 9),
      mk('D', 9),
      mk('H', 9),
      mk('C', 10), // deadwood to throw away
    ];
    expect(decideBotDraw(handWithJQK, mk('S', 14, 'ace'), DEFAULT_RULE_SETTINGS)).toBe('discard');
  });

  it('forbids Bot AI from declaring win with non-Ace/non-Joker card (e.g. 5♦) even when 13 cards are valid', () => {
    const valid13With5D = [
      mk('S', 6),
      mk('S', 7),
      mk('S', 8),
      mk('S', 9),
      mk('H', 11),
      mk('C', 11),
      mk('D', 11),
      mk('H', 2),
      mk('H', 3),
      mk('H', 4),
      mk('C', 8),
      mk('C', 9),
      mk('C', 10),
      mk('D', 5, 'non-closer'),
    ];
    const decision = decideBotDiscard(valid13With5D, null, DEFAULT_RULE_SETTINGS);
    expect(decision.canWin).toBe(false);
    expect(decision.card.id).toBe('bot-D-5-non-closer');
  });

  it('allows Bot AI to declare win when 13 cards are valid and 14th card is Joker, and holds spare Ace over normal deadwood', () => {
    const joker: Card = { id: 'bot-JKR-1', suit: 'JOKER', rank: 0, isJoker: true };
    const valid13WithJoker = [
      mk('S', 6),
      mk('S', 7),
      mk('S', 8),
      mk('S', 9),
      mk('H', 11),
      mk('C', 11),
      mk('D', 11),
      mk('H', 2),
      mk('H', 3),
      mk('H', 4),
      mk('C', 5),
      mk('C', 6),
      mk('C', 7),
      joker,
    ];
    const winDecision = decideBotDiscard(valid13WithJoker, null, DEFAULT_RULE_SETTINGS);
    expect(winDecision.canWin).toBe(true);
    expect(winDecision.card.isJoker).toBe(true);

    // Saat belum menang, Bot menahan As cadangan dan membuang kartu mati lain (misal 9♣)
    const handWithFreeAceAndDeadwood = [
      mk('S', 6),
      mk('S', 7),
      mk('S', 8),
      mk('S', 9),
      mk('H', 11),
      mk('C', 11),
      mk('D', 11),
      mk('H', 2),
      mk('H', 3),
      mk('C', 5),
      mk('C', 6),
      mk('C', 9, 'deadwood'),
      mk('D', 4, 'deadwood2'),
      mk('S', 14, 'spare-ace'),
    ];
    const holdDecision = decideBotDiscard(handWithFreeAceAndDeadwood, null, DEFAULT_RULE_SETTINGS);
    expect(holdDecision.canWin).toBe(false);
    expect(holdDecision.card.id).not.toBe('bot-S-14-spare-ace');
  });
});
