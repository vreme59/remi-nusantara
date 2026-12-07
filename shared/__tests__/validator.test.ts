import { describe, expect, it } from 'vitest';
import { Card, DEFAULT_RULE_SETTINGS, GameRuleSettings, NormalSuit, Rank } from '../types';
import {
  canDeclareWithCard,
  createDeck,
  evaluateHandGroups,
  findBestGrouping,
  getCardPoints,
  getInvalidDeclareReasons,
  isValidClosingCard,
  orderValidGroup,
  sortHandBySuit,
  validateGroup,
} from '../validator';

function mk(suit: NormalSuit, rank: Rank, suffix = '1'): Card {
  return {
    id: `test-${suit}-${rank}-${suffix}`,
    suit,
    rank,
    isJoker: false,
  };
}

function jkr(n = 1): Card {
  return {
    id: `test-JKR-${n}`,
    suit: 'JOKER',
    rank: 0,
    isJoker: true,
  };
}

describe('createDeck & getCardPoints', () => {
  it('creates 52 cards without jokers and 54 cards with jokers', () => {
    const deck52 = createDeck(false);
    expect(deck52).toHaveLength(52);
    expect(deck52.every((c) => !c.isJoker)).toBe(true);

    const deck54 = createDeck(true);
    expect(deck54).toHaveLength(54);
    expect(deck54.filter((c) => c.isJoker)).toHaveLength(2);

    expect(DEFAULT_RULE_SETTINGS.useJokers).toBe(true);
  });

  it('validates closing card strictly: only Ace (rank 14) or Joker', () => {
    expect(isValidClosingCard(mk('S', 14))).toBe(true);
    expect(isValidClosingCard(jkr(1))).toBe(true);
    expect(isValidClosingCard(mk('S', 13))).toBe(false);
    expect(isValidClosingCard(mk('H', 10))).toBe(false);
    expect(isValidClosingCard(mk('D', 5))).toBe(false);
    expect(isValidClosingCard(null)).toBe(false);
  });

  it('computes deadwood points accurately (2-10 face value, J/Q/K/A = 10, Joker = 0)', () => {
    expect(getCardPoints(mk('S', 2))).toBe(2);
    expect(getCardPoints(mk('H', 10))).toBe(10);
    expect(getCardPoints(mk('D', 11))).toBe(10);
    expect(getCardPoints(mk('C', 12))).toBe(10);
    expect(getCardPoints(mk('S', 13))).toBe(10);
    expect(getCardPoints(mk('H', 14))).toBe(10);
    expect(getCardPoints(jkr())).toBe(0);
  });
});

describe('validateGroup - Dual-Track Ace (A-10 dan J-Q-K-A terpisah)', () => {
  it('accepts valid 4 Dasar Murni on both number track (including A-2-3-4) and face track (J-Q-K-A)', () => {
    const aceLow4 = [mk('H', 14), mk('H', 2), mk('H', 3), mk('H', 4)];
    expect(validateGroup(aceLow4)).toMatchObject({ valid: true, type: 'PURE_4', points: 0 });

    const num4 = [mk('C', 2), mk('C', 3), mk('C', 4), mk('C', 5)];
    expect(validateGroup(num4)).toMatchObject({ valid: true, type: 'PURE_4', points: 0 });

    const numHigh4 = [mk('H', 7), mk('H', 8), mk('H', 9), mk('H', 10)];
    expect(validateGroup(numHigh4)).toMatchObject({ valid: true, type: 'PURE_4', points: 0 });

    const face4 = [mk('S', 11), mk('S', 12), mk('S', 13), mk('S', 14)];
    expect(validateGroup(face4)).toMatchObject({ valid: true, type: 'PURE_4', points: 0 });
  });

  it('rejects cross-track (10-J-Q, 10-J-Q-K, 9-10-J) and wrap-around (K-A-2, Q-K-A-2, K-A-2-3)', () => {
    expect(validateGroup([mk('S', 10), mk('S', 11), mk('S', 12)]).valid).toBe(false);
    expect(validateGroup([mk('C', 10), mk('C', 11), mk('C', 12), mk('C', 13)]).valid).toBe(false);
    expect(validateGroup([mk('S', 9), mk('S', 10), mk('S', 11)]).valid).toBe(false);
    expect(validateGroup([mk('S', 9), mk('S', 10), mk('S', 11), mk('S', 12)]).valid).toBe(false);
    // Wrap-around strictly rejected
    expect(validateGroup([mk('D', 13), mk('D', 14), mk('D', 2)]).valid).toBe(false);
    expect(validateGroup([mk('H', 12), mk('H', 13), mk('H', 14), mk('H', 2)]).valid).toBe(false);
    expect(validateGroup([mk('S', 13), mk('S', 14), mk('S', 2), mk('S', 3)]).valid).toBe(false);
  });

  it('rejects cross-track & wrap-around even with mixed suit or Joker', () => {
    expect(validateGroup([mk('S', 10), mk('H', 11), mk('D', 12)]).valid).toBe(false);
    expect(validateGroup([mk('S', 10), mk('S', 11), jkr(1)]).valid).toBe(false);
    expect(validateGroup([mk('H', 13), mk('H', 14), mk('S', 2)]).valid).toBe(false);
    expect(validateGroup([mk('H', 13), mk('H', 2), jkr(1)]).valid).toBe(false);
  });

  it('enforces 4 Dasar WAJIB MURNI (rejects mixed suits, sets of 4, and Jokers in 4-card groups)', () => {
    // 4 mixed suits
    expect(validateGroup([mk('S', 4), mk('H', 5), mk('D', 6), mk('C', 7)]).valid).toBe(false);
    // 4-of-a-kind set
    expect(validateGroup([mk('S', 7), mk('H', 7), mk('D', 7), mk('C', 7)]).valid).toBe(false);
    expect(validateGroup([mk('S', 14), mk('H', 14), mk('D', 14), mk('C', 14)]).valid).toBe(false);
    // 4 sequence with Joker
    expect(validateGroup([mk('S', 5), mk('S', 6), jkr(1), mk('S', 8)]).valid).toBe(false);
  });

  it('rejects Q-K-A (same suit, mixed suit, or with Joker) for 3 Dasar, requiring J-Q-K-A for 4 Dasar', () => {
    const qkaSame = validateGroup([mk('S', 12), mk('S', 13), mk('S', 14)]);
    expect(qkaSame.valid).toBe(false);
    expect(qkaSame.reason).toBe(
      'Ditolak: Q-K-A tidak bisa jadi 3 Dasar (khusus J-Q-K; jika pakai As wajib 4 Dasar J-Q-K-A).'
    );

    expect(validateGroup([mk('D', 12), mk('D', 13), mk('D', 14)]).valid).toBe(false);
    expect(validateGroup([mk('S', 12), mk('H', 13), mk('D', 14)]).valid).toBe(false);
    expect(validateGroup([mk('S', 12), jkr(1), mk('S', 14)]).valid).toBe(false);
    expect(validateGroup([mk('S', 13), jkr(1), mk('S', 14)]).valid).toBe(false);
  });

  it('validates 3 Dasar Murni (A-2-3, 6-7-8, J-Q-K) and 3 Dasar Tidak Murni (SET, MIXED_SEQ, Joker)', () => {
    // Pure 3 with Ace low & J-Q-K
    expect(validateGroup([mk('H', 14), mk('H', 2), mk('H', 3)]).type).toBe('PURE_3');
    expect(validateGroup([mk('D', 6), mk('D', 7), mk('D', 8)]).type).toBe('PURE_3');
    expect(validateGroup([mk('S', 11), mk('S', 12), mk('S', 13)]).type).toBe('PURE_3');
    expect(validateGroup([mk('C', 11), mk('C', 12), mk('C', 13)]).type).toBe('PURE_3');

    // Impure 3: Set (including J-J-J, 4-4-4, K-K-K, A-A-A)
    expect(validateGroup([mk('H', 11), mk('C', 11), mk('D', 11)])).toMatchObject({
      valid: true,
      type: 'IMPURE_3',
      subType: 'SET',
    });
    expect(validateGroup([mk('S', 4), mk('H', 4), mk('D', 4)])).toMatchObject({
      valid: true,
      type: 'IMPURE_3',
      subType: 'SET',
    });
    expect(validateGroup([mk('S', 13), mk('H', 13), mk('C', 13)])).toMatchObject({
      valid: true,
      type: 'IMPURE_3',
      subType: 'SET',
    });
    expect(validateGroup([mk('S', 14), mk('H', 14), mk('D', 14)])).toMatchObject({
      valid: true,
      type: 'IMPURE_3',
      subType: 'SET',
    });

    // Duplicate suit in Set must be rejected (2-deck edge case)
    expect(validateGroup([mk('S', 7, '1'), mk('S', 7, '2'), mk('D', 7)]).valid).toBe(false);

    // Mixed-suit sequences (including with Joker) MUST ALWAYS BE REJECTED!
    expect(validateGroup([mk('D', 2), mk('S', 3), mk('S', 4)]).valid).toBe(false);
    expect(validateGroup([mk('H', 14), mk('S', 2), mk('D', 3)]).valid).toBe(false);
    expect(validateGroup([mk('S', 11), mk('H', 12), mk('D', 13)]).valid).toBe(false);
    expect(validateGroup([mk('S', 6), jkr(1), mk('H', 8)]).valid).toBe(false);
    expect(validateGroup([mk('C', 14), mk('H', 2), jkr(1)]).valid).toBe(false);
    const mixedErr = validateGroup([mk('D', 2), mk('S', 3), mk('S', 4)], {
      useJokers: true,
      allowSets: true,
      allowMixedSuitSeq: true,
    });
    expect(mixedErr.valid).toBe(false);
    expect(mixedErr.reason).toBe(
      'Ditolak: Urutan 3 Dasar & 4 Dasar wajib simbol yang sama (tidak boleh beda simbol)!'
    );

    // Impure 3: Joker sequence within track with SAME suit (A-JKR-3 & J-JKR-K)
    expect(validateGroup([mk('S', 14), jkr(1), mk('S', 3)])).toMatchObject({
      valid: true,
      type: 'IMPURE_3',
      subType: 'JOKER_SEQ',
    });
    expect(validateGroup([mk('S', 11), jkr(1), mk('S', 13)])).toMatchObject({
      valid: true,
      type: 'IMPURE_3',
      subType: 'JOKER_SEQ',
    });
    expect(validateGroup([mk('S', 4), jkr(1), mk('S', 6)])).toMatchObject({
      valid: true,
      type: 'IMPURE_3',
      subType: 'JOKER_SEQ',
    });
  });

  it('respects allowSets flag and enforces same-suit sequences strictly', () => {
    const strictOnlyPure: GameRuleSettings = {
      useJokers: false,
      allowSets: false,
      allowMixedSuitSeq: false,
    };
    expect(validateGroup([mk('S', 7), mk('H', 7), mk('D', 7)], strictOnlyPure).valid).toBe(false);
    expect(validateGroup([mk('S', 4), mk('H', 5), mk('D', 6)], strictOnlyPure).valid).toBe(false);
    expect(validateGroup([mk('S', 4), mk('S', 5), mk('S', 6)], strictOnlyPure).valid).toBe(true);
  });

  it('rejects groups smaller than 3 or larger than 4', () => {
    expect(validateGroup([mk('S', 2), mk('S', 3)]).valid).toBe(false);
    expect(validateGroup([mk('S', 2), mk('S', 3), mk('S', 4), mk('S', 5), mk('S', 6)]).valid).toBe(
      false
    );
  });
});

describe('evaluateHandGroups - Syarat menang 4+3+3+3 (13 kartu)', () => {
  const pure4 = [mk('S', 11), mk('S', 12), mk('S', 13), mk('S', 14)];
  const pure3 = [mk('D', 6), mk('D', 7), mk('D', 8)];
  const impureSet = [mk('S', 7), mk('H', 7), mk('C', 7)];
  const impureJokerSeq = [mk('C', 2), jkr(1), mk('C', 4)];

  it('allows winning with 1 PURE_4 + 1 PURE_3 + 2 IMPURE_3 (SET + same-suit Joker)', () => {
    const res = evaluateHandGroups([pure4, pure3, impureSet, impureJokerSeq]);
    expect(res.canDeclare).toBe(true);
    expect(res.hasPure4).toBe(true);
    expect(res.hasPure3).toBe(true);
    expect(res.hasThreeThrees).toBe(true);
    expect(res.deadwoodPoints).toBe(0);
  });

  it('allows real-world winning hand: [6♠ 7♠ 8♠ 9♠], [J♥ J♣ J♦], [A♥ 2♥ 3♥], [5♣ 6♣ 7♣] + finisher A♠ or Joker', () => {
    const valid13 = [
      [mk('S', 6), mk('S', 7), mk('S', 8), mk('S', 9)],
      [mk('H', 11), mk('C', 11), mk('D', 11)],
      [mk('H', 14), mk('H', 2), mk('H', 3)],
      [mk('C', 5), mk('C', 6), mk('C', 7)],
    ];

    const aceFinisher = mk('S', 14);
    const resAce = canDeclareWithCard([...valid13, [aceFinisher]], aceFinisher.id, DEFAULT_RULE_SETTINGS);
    expect(resAce.canDeclare).toBe(true);
    expect(resAce.closingCardValid).toBe(true);
    expect(resAce.reasons).toEqual([]);
    expect(resAce.evaluation.hasPure4).toBe(true);
    expect(resAce.evaluation.pure3Count).toBe(2);
    expect(resAce.evaluation.total3Count).toBe(3);

    const jokerFinisher = jkr(1);
    const resJoker = canDeclareWithCard(
      [...valid13, [jokerFinisher]],
      jokerFinisher.id,
      DEFAULT_RULE_SETTINGS
    );
    expect(resJoker.canDeclare).toBe(true);
    expect(resJoker.closingCardValid).toBe(true);
    expect(resJoker.reasons).toEqual([]);
  });

  it('auto-detects valid 4+3+3+3 even when player has not manually split groups in hand dock', () => {
    // Reproduces screenshot: [9♠ JKR 10♠], [Q♥ J♥ K♥], [7♦ 5♦ 8♦ 6♥ 6♦], [A♦], [5♥ 7♥]
    const unsplitGroups = [
      [mk('S', 9), jkr(1), mk('S', 10)],
      [mk('H', 12), mk('H', 11), mk('H', 13)],
      [mk('D', 7), mk('D', 5), mk('D', 8), mk('H', 6), mk('D', 6)],
      [mk('D', 14)],
      [mk('H', 5), mk('H', 7)],
    ];
    const res = canDeclareWithCard(unsplitGroups, unsplitGroups[3][0].id, DEFAULT_RULE_SETTINGS);
    expect(res.canDeclare).toBe(true);
    expect(res.closingCardValid).toBe(true);
    expect(res.evaluation.canDeclare).toBe(true);
    expect(res.resolvedGroups).toHaveLength(4);
  });

  it('rejects declaring win if 13 cards are valid but closing card is NOT Ace or Joker (K♠, 10♥, 5♦)', () => {
    const valid13 = [
      [mk('S', 6), mk('S', 7), mk('S', 8), mk('S', 9)],
      [mk('H', 11), mk('C', 11), mk('D', 11)],
      [mk('H', 14), mk('H', 2), mk('H', 3)],
      [mk('C', 5), mk('C', 6), mk('C', 7)],
    ];

    for (const badFinisher of [mk('S', 13), mk('H', 10), mk('D', 5)]) {
      const res = getInvalidDeclareReasons(
        [...valid13, [badFinisher]],
        badFinisher.id,
        DEFAULT_RULE_SETTINGS
      );
      expect(res.evaluation.canDeclare).toBe(true); // 13 kartu sisa valid
      expect(res.closingCardValid).toBe(false);
      expect(res.canDeclare).toBe(false); // tetap DITOLAK karena bukan As/Joker!
      expect(res.reasons).toContain(
        'Ditolak: Menutup permainan WAJIB memakai kartu As (A) atau Joker!'
      );
    }
  });

  it('rejects winning if 4 Dasar is pure but there is NO 3 Dasar Murni', () => {
    const impureSet2 = [mk('S', 2), mk('H', 2), mk('D', 2)];
    const res = evaluateHandGroups([pure4, impureSet, impureJokerSeq, impureSet2]);
    expect(res.hasPure4).toBe(true);
    expect(res.hasPure3).toBe(false);
    expect(res.canDeclare).toBe(false);
  });

  it('rejects winning if total cards != 13 (e.g., 14 cards before discard or 12 cards)', () => {
    const extraCardGroup = [mk('C', 9)];
    const res14 = evaluateHandGroups([pure4, pure3, impureSet, impureJokerSeq, extraCardGroup]);
    expect(res14.canDeclare).toBe(false);
  });

  it('caps deadwood points at 80 and counts all cards if player has no pure group', () => {
    // 13 high cards with zero pure groups -> total > 80, capped at 80
    const allHigh = [
      [mk('S', 14), mk('H', 13), mk('D', 12), mk('C', 11)], // 40pt invalid (mixed)
      [mk('H', 14), mk('D', 13), mk('C', 12)], // 30pt
      [mk('D', 14), mk('C', 13), mk('S', 12)], // 30pt
      [mk('C', 14), mk('S', 10), mk('H', 10)], // 30pt
    ];
    const res = evaluateHandGroups(allHigh);
    expect(res.hasAnyPure).toBe(false);
    expect(res.deadwoodPoints).toBe(80);
  });

  it('only counts invalid groups as deadwood once player has >= 1 pure group', () => {
    const res = evaluateHandGroups([pure3, [mk('H', 5), mk('C', 9)]]);
    expect(res.hasAnyPure).toBe(true);
    expect(res.deadwoodPoints).toBe(14);
  });
});

describe('findBestGrouping & orderValidGroup', () => {
  it('finds winning 4+3+3+3 partition from unordered 13 cards without mixed-suit sequences', () => {
    const cards13 = [
      mk('C', 4),
      mk('S', 14),
      mk('D', 7),
      mk('C', 7),
      mk('S', 11),
      mk('D', 6),
      mk('C', 3),
      mk('S', 13),
      mk('D', 8),
      mk('S', 7),
      mk('C', 2),
      mk('S', 12),
      mk('H', 7),
    ];
    const { groups, evaluation } = findBestGrouping(cards13, DEFAULT_RULE_SETTINGS);
    expect(evaluation.canDeclare).toBe(true);
    expect(groups).toHaveLength(4);
    expect(groups[0].map((c) => c.rank)).toEqual([11, 12, 13, 14]);
  });

  it('never forms mixed-suit sequences (including Joker + mismatched suits) in findBestGrouping', () => {
    const mixedOnly = [mk('D', 2), mk('H', 3), mk('S', 4), mk('C', 14), mk('H', 8), jkr(1)];
    const { evaluation } = findBestGrouping(mixedOnly, {
      useJokers: true,
      allowSets: true,
      allowMixedSuitSeq: true,
    });
    expect(evaluation.total3Count).toBe(0);
    expect(evaluation.pure3Count).toBe(0);
  });

  it('never groups 10-J-Q-K or K-A-2, while validly grouping A-2-3 during findBestGrouping', () => {
    const trapCards = [
      mk('S', 10),
      mk('S', 11),
      mk('S', 12),
      mk('S', 13),
      mk('D', 13),
      mk('D', 14),
      mk('D', 2),
      mk('H', 14),
      mk('H', 2),
      mk('H', 3),
    ];
    const { evaluation } = findBestGrouping(trapCards, DEFAULT_RULE_SETTINGS);
    // 10S cannot connect to J-Q-K (so pure4Count=0), D-K-A-2 cannot wrap,
    // while S-J-Q-K (PURE_3) and H-A-2-3 (PURE_3) are valid!
    expect(evaluation.pure4Count).toBe(0);
    expect(evaluation.pure3Count).toBe(2);
  });

  it('never forms 3-card Q-K-A in findBestGrouping while allowing J-Q-K-A as 4 Dasar', () => {
    const qkaOnly = [mk('S', 12), mk('S', 13), mk('S', 14), mk('H', 12), mk('D', 13)];
    const { evaluation } = findBestGrouping(qkaOnly, DEFAULT_RULE_SETTINGS);
    expect(evaluation.total3Count).toBe(0);
    expect(evaluation.pure3Count).toBe(0);

    const jqka = [mk('S', 11), mk('S', 12), mk('S', 13), mk('S', 14)];
    const res4 = findBestGrouping(jqka, DEFAULT_RULE_SETTINGS);
    expect(res4.evaluation.pure4Count).toBe(1);
  });

  it('orders Ace on the left for A-2-3(-4), J-Q-K-A for 4 Dasar, and Joker as J in Q-K-JKR', () => {
    const lowSeq = orderValidGroup([mk('H', 3), mk('H', 14), mk('H', 2)]);
    expect(lowSeq.map((c) => c.rank)).toEqual([14, 2, 3]);

    const low4Seq = orderValidGroup([mk('H', 4), mk('H', 2), mk('H', 14), mk('H', 3)]);
    expect(low4Seq.map((c) => c.rank)).toEqual([14, 2, 3, 4]);

    const high4Seq = orderValidGroup([mk('S', 14), mk('S', 11), mk('S', 13), mk('S', 12)]);
    expect(high4Seq.map((c) => c.rank)).toEqual([11, 12, 13, 14]);

    const faceJokerSeq = orderValidGroup([mk('S', 13), mk('S', 12), jkr(1)], {
      ...DEFAULT_RULE_SETTINGS,
      useJokers: true,
    });
    expect(faceJokerSeq.map((c) => (c.isJoker ? 'JKR' : c.rank))).toEqual(['JKR', 12, 13]);

    const aceJokerSeq = orderValidGroup([mk('S', 3), jkr(1), mk('S', 14)], {
      ...DEFAULT_RULE_SETTINGS,
      useJokers: true,
    });
    expect(aceJokerSeq.map((c) => (c.isJoker ? 'JKR' : c.rank))).toEqual([14, 'JKR', 3]);
  });

  it('orders joker sequence properly in orderValidGroup', () => {
    const seq = [mk('S', 9), jkr(1), mk('S', 7)];
    const ordered = orderValidGroup(seq, { ...DEFAULT_RULE_SETTINGS, useJokers: true });
    expect(ordered.map((c) => (c.isJoker ? 'JKR' : c.rank))).toEqual([7, 'JKR', 9]);
  });
});

describe('sortHandBySuit - Urutkan berdasarkan gambar/simbol sama', () => {
  it('groups cards strictly by suit (S -> H -> C -> D -> Joker) without mixing suits', () => {
    const mixed = [
      mk('D', 8),
      mk('S', 9),
      jkr(1),
      mk('H', 7),
      mk('S', 8),
      mk('H', 3),
      mk('H', 14),
      mk('H', 2),
      mk('S', 14),
      mk('S', 13),
      mk('S', 2),
    ];
    const groups = sortHandBySuit(mixed);
    // Hanya ada S, H, D, dan JOKER (tidak ada C karena tidak dipegang)
    expect(groups).toHaveLength(4);

    // Sekop punya A, 2, K -> karena ada K, A ditaruh paling kanan
    expect(groups[0].map((c) => `${c.suit}-${c.rank}`)).toEqual([
      'S-2',
      'S-8',
      'S-9',
      'S-13',
      'S-14',
    ]);

    // Hati punya A, 2, 3, 7 tanpa Q/K -> A ditaruh paling kiri
    expect(groups[1].map((c) => `${c.suit}-${c.rank}`)).toEqual(['H-14', 'H-2', 'H-3', 'H-7']);

    // Ketupat
    expect(groups[2].map((c) => `${c.suit}-${c.rank}`)).toEqual(['D-8']);

    // Joker terpisah di paling kanan
    expect(groups[3].map((c) => c.isJoker)).toEqual([true]);
  });

  it('places Ace on the right when no 2 is present in the suit', () => {
    const clubs = [mk('C', 14), mk('C', 5), mk('C', 9)];
    const groups = sortHandBySuit(clubs);
    expect(groups).toHaveLength(1);
    expect(groups[0].map((c) => c.rank)).toEqual([5, 9, 14]);
  });
});
