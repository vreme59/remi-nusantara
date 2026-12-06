import {
  BestGroupingResult,
  Card,
  DEFAULT_RULE_SETTINGS,
  GameRuleSettings,
  GroupValidation,
  HandEvaluation,
  NormalSuit,
  Rank,
  Suit,
} from './types';

export const SUITS: readonly NormalSuit[] = ['S', 'H', 'C', 'D'] as const;

export const SUIT_META: Record<
  Suit,
  { symbol: string; name: string; colorClass: string; proColorClass: string }
> = {
  S: { symbol: '♠', name: 'Sekop', colorClass: 'text-slate-900', proColorClass: 'text-slate-900' },
  H: { symbol: '♥', name: 'Hati', colorClass: 'text-red-600', proColorClass: 'text-red-600' },
  C: { symbol: '♣', name: 'Keriting', colorClass: 'text-slate-900', proColorClass: 'text-emerald-700' },
  D: { symbol: '♦', name: 'Ketupat', colorClass: 'text-red-600', proColorClass: 'text-blue-600' },
  JOKER: { symbol: '★', name: 'Joker', colorClass: 'text-amber-300', proColorClass: 'text-amber-300' },
};

export const RANK_LABELS: Record<Rank, string> = {
  0: 'JOKER',
  2: '2',
  3: '3',
  4: '4',
  5: '5',
  6: '6',
  7: '7',
  8: '8',
  9: '9',
  10: '10',
  11: 'J',
  12: 'Q',
  13: 'K',
  14: 'A',
};

export interface TrackSpec {
  readonly name: 'NUM' | 'FACE';
  readonly min: number;
  readonly max: number;
}

/**
 * Dua jalur urutan yang DILARANG keras dicampur:
 * - TRACK_NUM (Jalur Angka): A(1) - 2 - 3 - 4 - 5 - 6 - 7 - 8 - 9 - 10
 * - TRACK_FACE (Jalur Gambar 4 Dasar): J(11) - Q(12) - K(13) - A(14)
 * - TRACK_FACE_3 (Jalur Gambar 3 Dasar): KHUSUS J(11) - Q(12) - K(13) (Q-K-A DILARANG!)
 */
export const TRACK_NUM: TrackSpec = { name: 'NUM', min: 1, max: 10 };
export const TRACK_FACE: TrackSpec = { name: 'FACE', min: 11, max: 14 };
export const TRACK_FACE_3: TrackSpec = { name: 'FACE', min: 11, max: 13 };

export function getRankOnTrack(rank: Rank | number, track: TrackSpec): number | null {
  if (track.name === 'NUM') {
    if (rank === 14) return 1;
    if (rank >= 2 && rank <= 10) return rank;
    return null;
  }
  if (rank >= track.min && rank <= track.max) return rank;
  return null;
}

export function getTrack(rank: Rank | number): TrackSpec | null {
  if (rank >= 2 && rank <= 10) return TRACK_NUM;
  if (rank >= 11 && rank <= 14) return TRACK_FACE;
  return null;
}

export function getSameTrackRankDiff(
  rankA: Rank | number,
  rankB: Rank | number,
  forThreeCard = false
): number | null {
  let bestDiff: number | null = null;
  const tracks = forThreeCard ? [TRACK_NUM, TRACK_FACE_3] : [TRACK_NUM, TRACK_FACE];
  for (const track of tracks) {
    const rA = getRankOnTrack(rankA, track);
    const rB = getRankOnTrack(rankB, track);
    if (rA !== null && rB !== null) {
      const diff = Math.abs(rA - rB);
      if (bestDiff === null || diff < bestDiff) bestDiff = diff;
    }
  }
  return bestDiff;
}

export function getCardPoints(card: Card | null | undefined): number {
  if (!card || card.isJoker) return 0;
  return card.rank >= 11 ? 10 : card.rank; // J, Q, K, A = 10 pt; 2..10 = angkanya
}

/**
 * Menutup permainan (kartu ke-14 di Slot Tutup) WAJIB memakai Kartu As (A, rank 14) atau Joker.
 */
export function isValidClosingCard(card: Card | null | undefined): boolean {
  return Boolean(card && (card.isJoker || card.rank === 14));
}

export function formatCardShort(card: Card | null | undefined): string {
  if (!card) return '';
  if (card.isJoker) return '🃏 Joker';
  return `${RANK_LABELS[card.rank]}${SUIT_META[card.suit].symbol}`;
}

export function shuffleArray<T>(arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function createDeck(useJokers: boolean, numDecks: 1 | 2 = 1): Card[] {
  const cards: Card[] = [];
  let uid = 1;
  for (let d = 0; d < numDecks; d++) {
    for (const suit of SUITS) {
      for (let rank = 2 as Rank; rank <= 14; rank = (rank + 1) as Rank) {
        cards.push({
          id: `c-${suit}-${rank}-${uid++}`,
          suit,
          rank,
          isJoker: false,
        });
      }
    }
    if (useJokers) {
      cards.push({ id: `c-JKR-1-${uid++}`, suit: 'JOKER', rank: 0, isJoker: true });
      cards.push({ id: `c-JKR-2-${uid++}`, suit: 'JOKER', rank: 0, isJoker: true });
    }
  }
  return shuffleArray(cards);
}

/**
 * Memvalidasi satu grup kartu sesuai aturan ketat:
 * - 4 kartu: HANYA valid jika 4 DASAR MURNI (simbol sama, berurutan, satu jalur 2..10 atau J..A, tanpa Joker).
 * - 3 kartu:
 *   1) 3 DASAR MURNI (simbol sama, berurutan, satu jalur, tanpa Joker)
 *   2) 3 DASAR TIDAK MURNI:
 *      - Urutan simbol sama + Joker (jika Joker ada, tetap satu jalur)
 *      - Set / Tris (angka sama beda simbol, jika allowSets ON)
 *      - Urutan beda simbol dalam satu jalur (jika allowMixedSuitSeq ON)
 * - Selain 3 atau 4 kartu: BELUM VALID.
 */
export function validateGroup(
  cards: readonly Card[],
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): GroupValidation {
  const n = cards.length;
  const pts = cards.reduce((s, c) => s + getCardPoints(c), 0);

  if (n === 0) return { valid: false, type: 'EMPTY', label: '', reason: '', points: 0 };
  if (n < 3) {
    return {
      valid: false,
      type: 'INVALID',
      label: `✕ BELUM VALID (${pts} pt)`,
      reason: 'Minimal 3 kartu per grup',
      points: pts,
    };
  }
  if (n > 4) {
    return {
      valid: false,
      type: 'INVALID',
      label: `✕ BELUM VALID (${pts} pt)`,
      reason: 'Maksimal 4 kartu (formasi 4+3+3+3)',
      points: pts,
    };
  }

  const jokers = cards.filter((c) => c.isJoker);
  const naturals = cards.filter((c) => !c.isJoker);
  const hasJoker = jokers.length > 0;

  // Helper cek semua kartu natural berada di satu jalur yang sama:
  // Untuk 4 kartu: NUM = A(1)..10 atau FACE = J(11)..A(14)
  // Untuk 3 kartu: NUM = A(1)..10 atau FACE_3 = J(11)..K(13) (Q-K-A DILARANG untuk 3 Dasar!)
  const faceTrackForN = n === 3 ? TRACK_FACE_3 : TRACK_FACE;
  const fitsNum = naturals.every((c) => getRankOnTrack(c.rank, TRACK_NUM) !== null);
  const fitsFace = naturals.every((c) => getRankOnTrack(c.rank, faceTrackForN) !== null);
  const activeTrack: TrackSpec = fitsNum ? TRACK_NUM : faceTrackForN;
  const sameTrack = naturals.length === 0 ? true : fitsNum || fitsFace;

  // Cek apakah ada pelanggaran lintas jalur nyata (10-J-Q, 10-J-Q-K, K-A-2, Q-K-A pada 3 kartu)
  const crossesTrack = naturals.length >= 2 && !sameTrack;
  const rawMin = naturals.length > 0 ? Math.min(...naturals.map((c) => c.rank)) : 0;
  const rawMax = naturals.length > 0 ? Math.max(...naturals.map((c) => c.rank)) : 0;
  const hasWrapAround =
    crossesTrack &&
    naturals.some((c) => c.rank === 14) &&
    naturals.some((c) => c.rank === 13) &&
    naturals.some((c) => c.rank === 2);
  const hasTenAndFace =
    crossesTrack &&
    rawMax - rawMin <= n &&
    naturals.some((c) => c.rank >= 9 && c.rank <= 10) &&
    naturals.some((c) => c.rank >= 11 && c.rank <= 12);
  const hasFaceAndAceInThree =
    n === 3 &&
    crossesTrack &&
    naturals.every((c) => c.rank >= 11) &&
    naturals.some((c) => c.rank === 14) &&
    naturals.some((c) => c.rank >= 12 && c.rank <= 13);

  // Helper cek apakah urutan natural murni berurutan tanpa loncat & tanpa duplikat pada jalur aktif
  const natRanks = sameTrack
    ? naturals.map((c) => getRankOnTrack(c.rank, activeTrack) ?? c.rank)
    : naturals.map((c) => c.rank);
  const uniqueRanks = new Set(natRanks).size === naturals.length;
  const allSameSuit = naturals.length > 0 && naturals.every((c) => c.suit === naturals[0].suit);

  let isConsecutiveExact = false;
  if (!hasJoker && uniqueRanks && sameTrack) {
    const sorted = [...natRanks].sort((a, b) => a - b);
    isConsecutiveExact = sorted[sorted.length - 1] - sorted[0] === n - 1;
  }

  // ===== KASUS 4 KARTU (4 DASAR WAJIB MURNI!) =====
  if (n === 4) {
    if (!hasJoker && allSameSuit && isConsecutiveExact) {
      return {
        valid: true,
        type: 'PURE_4',
        size: 4,
        label: '✓ 4 DASAR MURNI',
        reason: '',
        points: 0,
      };
    }

    let reason = '4 Dasar wajib Murni (4 kartu urut & simbol sama)';
    if (hasJoker) {
      reason = '4 Dasar wajib Murni tanpa Joker!';
    } else if (crossesTrack) {
      if (hasWrapAround) reason = 'Ditolak: Urutan tidak boleh melingkar K–A–2!';
      else if (hasTenAndFace) reason = 'Ditolak: 10 tidak boleh nyambung ke J–Q–K!';
    } else if (!allSameSuit && uniqueRanks && sameTrack) {
      const sorted = [...natRanks].sort((a, b) => a - b);
      if (sorted[3] - sorted[0] === 3) {
        reason = '4 Dasar wajib simbol sama (harus Murni)!';
      }
    } else if (naturals.length > 0 && naturals.every((c) => c.rank === naturals[0].rank)) {
      reason = '4 Dasar tidak boleh Set — wajib urutan Murni!';
    }

    return {
      valid: false,
      type: 'INVALID',
      label: `✕ BELUM VALID (${pts} pt)`,
      reason,
      points: pts,
    };
  }

  // ===== KASUS 3 KARTU (3 DASAR MURNI ATAU TIDAK MURNI) =====
  // 1) Cek 3 DASAR MURNI (simbol sama, berurutan, satu jalur, tanpa Joker)
  if (!hasJoker && allSameSuit && isConsecutiveExact) {
    return {
      valid: true,
      type: 'PURE_3',
      size: 3,
      label: '✓ 3 DASAR MURNI',
      reason: '',
      points: 0,
    };
  }

  // 2) Cek 3 DASAR TIDAK MURNI: Urutan Simbol Sama + Joker (tetap wajib satu jalur!)
  if (hasJoker && sameTrack && (naturals.length === 0 || (allSameSuit && uniqueRanks))) {
    if (naturals.length <= 1) {
      return {
        valid: true,
        type: 'IMPURE_3',
        subType: 'JOKER_SEQ',
        size: 3,
        label: '★ TIDAK MURNI (Joker)',
        reason: '',
        points: 0,
      };
    }
    const minR = Math.min(...natRanks);
    const maxR = Math.max(...natRanks);
    if (maxR - minR + 1 <= 3) {
      return {
        valid: true,
        type: 'IMPURE_3',
        subType: 'JOKER_SEQ',
        size: 3,
        label: '★ TIDAK MURNI (Joker)',
        reason: '',
        points: 0,
      };
    }
  }

  // 3) Cek 3 DASAR TIDAK MURNI: Set / Tris (angka sama, simbol berbeda)
  if (settings.allowSets && naturals.length > 0) {
    const allSameRank = naturals.every((c) => c.rank === naturals[0].rank);
    const uniqueSuits = new Set(naturals.map((c) => c.suit)).size === naturals.length;
    if (allSameRank && uniqueSuits) {
      return {
        valid: true,
        type: 'IMPURE_3',
        subType: 'SET',
        size: 3,
        label: '★ TIDAK MURNI (Set)',
        reason: '',
        points: 0,
      };
    }
  }

  // 4) Cek 3 DASAR TIDAK MURNI: Urutan Beda Simbol (tetap wajib satu jalur!)
  if (settings.allowMixedSuitSeq && sameTrack && uniqueRanks && naturals.length > 0) {
    const minR = Math.min(...natRanks);
    const maxR = Math.max(...natRanks);
    if (maxR - minR + 1 <= 3) {
      return {
        valid: true,
        type: 'IMPURE_3',
        subType: 'MIXED_SEQ',
        size: 3,
        label: '★ TIDAK MURNI (Beda Simbol)',
        reason: '',
        points: 0,
      };
    }
  }

  // 5) Tidak Valid — deteksi alasan spesifik
  let reason = 'Belum membentuk 3 Dasar';
  if (crossesTrack) {
    if (hasWrapAround) reason = 'Ditolak: Urutan tidak boleh melingkar K–A–2!';
    else if (hasTenAndFace) reason = 'Ditolak: 10 tidak boleh nyambung ke J–Q–K!';
    else if (hasFaceAndAceInThree)
      reason = 'Ditolak: Q-K-A tidak bisa jadi 3 Dasar (khusus J-Q-K; jika pakai As wajib 4 Dasar J-Q-K-A).';
  } else if (
    !settings.allowSets &&
    naturals.length >= 2 &&
    naturals.every((c) => c.rank === naturals[0].rank)
  ) {
    reason = 'Opsi Set/Tris sedang dimatikan di Pengaturan';
  } else if (
    !settings.allowMixedSuitSeq &&
    sameTrack &&
    uniqueRanks &&
    naturals.length >= 2 &&
    Math.max(...natRanks) - Math.min(...natRanks) + 1 <= 3
  ) {
    reason = 'Opsi Urutan Beda Simbol dimatikan di Pengaturan';
  }

  return {
    valid: false,
    type: 'INVALID',
    label: `✕ BELUM VALID (${pts} pt)`,
    reason,
    points: pts,
  };
}

/**
 * Mengevaluasi keseluruhan grup di tangan (untuk checklist & syarat menang 13 kartu).
 * Syarat Menang 13 Kartu:
 * - Tepat 1 grup 4 Dasar Murni (PURE_4 === 1)
 * - Minimal 1 grup 3 Dasar Murni (PURE_3 >= 1)
 * - Total grup 3 Dasar valid === 3 (PURE_3 + IMPURE_3 === 3)
 * - Semua 13 kartu tergabung dalam grup valid (tidak ada grup INVALID)
 */
export function evaluateHandGroups(
  groups: readonly (readonly Card[])[],
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): HandEvaluation {
  const nonEmpty = groups.filter((g) => g.length > 0);
  const groupEvals = nonEmpty.map((g) => validateGroup(g, settings));

  let pure4Count = 0;
  let pure3Count = 0;
  let total3Count = 0;
  let allValid = nonEmpty.length > 0;
  let totalCards = 0;
  let allCardsPoints = 0;
  let invalidCardsPoints = 0;

  nonEmpty.forEach((g, idx) => {
    totalCards += g.length;
    const ev = groupEvals[idx];
    const gPts = g.reduce((s, c) => s + getCardPoints(c), 0);
    allCardsPoints += gPts;

    if (ev.type === 'PURE_4') {
      pure4Count++;
    } else if (ev.type === 'PURE_3') {
      pure3Count++;
      total3Count++;
    } else if (ev.type === 'IMPURE_3') {
      total3Count++;
    } else {
      allValid = false;
      invalidCardsPoints += gPts;
    }
  });

  const hasPure4 = pure4Count === 1;
  const hasPure3 = pure3Count >= 1;
  const hasThreeThrees = total3Count === 3;
  const canDeclare = totalCards === 13 && allValid && hasPure4 && hasPure3 && hasThreeThrees;

  // Jika sudah punya minimal 1 grup murni (4 dasar murni atau 3 dasar murni), hanya hitung kartu mati (grup belum valid)
  const hasAnyPure = pure4Count >= 1 || pure3Count >= 1;
  const deadwoodPoints = Math.min(80, hasAnyPure ? invalidCardsPoints : allCardsPoints);

  return {
    groupEvals,
    pure4Count,
    pure3Count,
    total3Count,
    totalCards,
    allValid,
    hasPure4,
    hasPure3,
    hasThreeThrees,
    hasAnyPure,
    canDeclare,
    deadwoodPoints,
  };
}

/**
 * Mengurutkan kartu di dalam 1 grup valid (khusus untuk Auto-Sort & tampilan Akhir Ronde).
 */
export function orderValidGroup(
  cards: readonly Card[],
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): Card[] {
  const ev = validateGroup(cards, settings);
  const naturalsAll = cards.filter((c) => !c.isJoker);
  const fitsNum = naturalsAll.every((c) => getRankOnTrack(c.rank, TRACK_NUM) !== null);
  const faceTrack = cards.length === 3 ? TRACK_FACE_3 : TRACK_FACE;
  const activeTrack = fitsNum ? TRACK_NUM : faceTrack;
  const trackRank = (c: Card) => getRankOnTrack(c.rank, activeTrack) ?? c.rank;

  if (ev.type === 'PURE_4' || ev.type === 'PURE_3') {
    return [...cards].sort((a, b) => trackRank(a) - trackRank(b));
  }
  if (ev.type === 'IMPURE_3' && (ev.subType === 'JOKER_SEQ' || ev.subType === 'MIXED_SEQ')) {
    const jokers = cards.filter((c) => c.isJoker);
    const naturals = naturalsAll.slice().sort((a, b) => trackRank(a) - trackRank(b));
    if (naturals.length === 0) return [...cards];
    if (jokers.length === 0) return naturals;

    const minR = trackRank(naturals[0]);
    const start = Math.max(activeTrack.min, Math.min(minR, activeTrack.max - 2));
    const byRank = new Map<number, Card>(naturals.map((c) => [trackRank(c), c]));
    const out: Card[] = [];
    let j = 0;
    for (let r = start; r < start + 3; r++) {
      const cardAtRank = byRank.get(r);
      if (cardAtRank) out.push(cardAtRank);
      else if (j < jokers.length) out.push(jokers[j++]);
    }
    while (j < jokers.length) out.push(jokers[j++]);
    return out;
  }
  return [...cards].sort((a, b) => {
    if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
    if (a.suit !== b.suit) {
      return SUITS.indexOf(a.suit as NormalSuit) - SUITS.indexOf(b.suit as NormalSuit);
    }
    return a.rank - b.rank;
  });
}

/**
 * Mengurutkan seluruh kartu tangan murni berdasarkan gambar/simbol yang sama:
 * ♠ -> ♥ -> ♣ -> ♦ -> Joker (paling kanan).
 * Penempatan cerdas kartu As:
 * - Jika di simbol tersebut ada As & 2 serta tidak ada Q/K, As ditaruh paling kiri (1).
 * - Selain itu (atau jika ada Q/K), As ditaruh paling kanan (14).
 */
export function sortHandBySuit(cards: readonly Card[]): Card[][] {
  const buckets: Record<Suit, Card[]> = { S: [], H: [], C: [], D: [], JOKER: [] };
  for (const c of cards) {
    buckets[c.isJoker ? 'JOKER' : c.suit].push(c);
  }

  const groups: Card[][] = [];
  for (const s of SUITS) {
    const list = buckets[s];
    if (list.length === 0) continue;

    const has2 = list.some((c) => c.rank === 2);
    const hasQOrK = list.some((c) => c.rank === 12 || c.rank === 13);
    const placeAceLow = has2 && !hasQOrK;

    list.sort((a, b) => {
      const rA = placeAceLow && a.rank === 14 ? 1 : a.rank;
      const rB = placeAceLow && b.rank === 14 ? 1 : b.rank;
      return rA - rB;
    });
    groups.push(list);
  }

  if (buckets.JOKER.length > 0) {
    groups.push(buckets.JOKER);
  }
  return groups;
}

type Cand3Kind = 'PURE_3' | 'IMPURE_JOKER' | 'SET' | 'MIXED_SEQ';

interface Candidate4 {
  mask: number;
  idxs: number[];
  kind: 'PURE_4';
  pts: number;
}

interface Candidate3 {
  mask: number;
  idxs: number[];
  kind: Cand3Kind;
  pts: number;
}

const PRIO: Record<Cand3Kind, number> = {
  PURE_3: 3,
  IMPURE_JOKER: 2,
  SET: 1,
  MIXED_SEQ: 1,
};

/**
 * Mencari susunan grup terbaik untuk 13 atau 14 kartu sesuai aturan persis:
 * Maksimal 1 grup PURE_4 + maksimal 3 grup 3-dasar (prioritas PURE_3 lalu IMPURE_3).
 * Berjalan sangat cepat (< 5ms) karena kedalaman pencarian maksimal 4 grup.
 */
export function findBestGrouping(
  cards: readonly Card[],
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): BestGroupingResult {
  const n = cards.length;
  if (n === 0) return { groups: [], evaluation: evaluateHandGroups([], settings) };

  const jokerIdxs: number[] = [];
  const natIdxs: number[] = [];
  cards.forEach((c, i) => (c.isJoker ? jokerIdxs.push(i) : natIdxs.push(i)));

  const pure4List: Candidate4[] = [];
  const cand3Map = new Map<number, Candidate3>();

  function addCand3(idxs: number[], kind: Cand3Kind): void {
    let mask = 0;
    let pts = 0;
    for (const i of idxs) {
      mask |= 1 << i;
      pts += getCardPoints(cards[i]);
    }
    const ex = cand3Map.get(mask);
    if (!ex || PRIO[kind] > PRIO[ex.kind]) {
      cand3Map.set(mask, { mask, idxs, kind, pts });
    }
  }

  // 1) Kumpulkan semua kandidat PURE_4 (J..A) dan PURE_3 / IMPURE_JOKER (khusus J..K)
  for (const suit of SUITS) {
    // 1a) PURE_4 di TRACK_NUM (A..10) & TRACK_FACE (J..A)
    for (const track of [TRACK_NUM, TRACK_FACE]) {
      const rankToIdx = new Map<number, number>();
      for (const i of natIdxs) {
        const r = getRankOnTrack(cards[i].rank, track);
        if (cards[i].suit === suit && r !== null) {
          if (!rankToIdx.has(r)) rankToIdx.set(r, i);
        }
      }
      for (let r = track.min; r <= track.max - 3; r++) {
        const i0 = rankToIdx.get(r);
        const i1 = rankToIdx.get(r + 1);
        const i2 = rankToIdx.get(r + 2);
        const i3 = rankToIdx.get(r + 3);
        if (i0 !== undefined && i1 !== undefined && i2 !== undefined && i3 !== undefined) {
          const idxs = [i0, i1, i2, i3];
          let mask = 0;
          let pts = 0;
          for (const i of idxs) {
            mask |= 1 << i;
            pts += getCardPoints(cards[i]);
          }
          pure4List.push({ mask, idxs, kind: 'PURE_4', pts });
        }
      }
    }

    // 1b) PURE_3 & IMPURE_JOKER di TRACK_NUM (A..10) & TRACK_FACE_3 (khusus J..K, tolak Q-K-A!)
    for (const track of [TRACK_NUM, TRACK_FACE_3]) {
      const rankToIdx = new Map<number, number>();
      for (const i of natIdxs) {
        const r = getRankOnTrack(cards[i].rank, track);
        if (cards[i].suit === suit && r !== null) {
          if (!rankToIdx.has(r)) rankToIdx.set(r, i);
        }
      }
      // PURE_3
      for (let r = track.min; r <= track.max - 2; r++) {
        const i0 = rankToIdx.get(r);
        const i1 = rankToIdx.get(r + 1);
        const i2 = rankToIdx.get(r + 2);
        if (i0 !== undefined && i1 !== undefined && i2 !== undefined) {
          addCand3([i0, i1, i2], 'PURE_3');
        }
      }
      // IMPURE_JOKER (same suit + Joker di jalur sama)
      if (jokerIdxs.length > 0) {
        const inTrack = natIdxs.filter(
          (i) => cards[i].suit === suit && getRankOnTrack(cards[i].rank, track) !== null
        );
        for (let a = 0; a < inTrack.length; a++) {
          for (let b = a + 1; b < inTrack.length; b++) {
            const rA = getRankOnTrack(cards[inTrack[a]].rank, track)!;
            const rB = getRankOnTrack(cards[inTrack[b]].rank, track)!;
            const diff = Math.abs(rA - rB);
            if (diff === 1 || diff === 2) {
              for (const ji of jokerIdxs) addCand3([inTrack[a], inTrack[b], ji], 'IMPURE_JOKER');
            }
          }
          if (jokerIdxs.length >= 2) {
            addCand3([inTrack[a], jokerIdxs[0], jokerIdxs[1]], 'IMPURE_JOKER');
          }
        }
      }
    }
  }

  // 2) Kandidat SET (3 kartu angka sama beda simbol)
  if (settings.allowSets) {
    const byRank = new Map<number, number[]>();
    for (const i of natIdxs) {
      const r = cards[i].rank;
      let list = byRank.get(r);
      if (!list) {
        list = [];
        byRank.set(r, list);
      }
      list.push(i);
    }
    for (const idxs of byRank.values()) {
      const k = idxs.length;
      if (k >= 3) {
        for (let a = 0; a < k; a++) {
          for (let b = a + 1; b < k; b++) {
            for (let c = b + 1; c < k; c++) {
              // Pastikan simbol unik pada mode multi-dek (tidak boleh 7♠ 7♠ 7♥)
              const sA = cards[idxs[a]].suit;
              const sB = cards[idxs[b]].suit;
              const sC = cards[idxs[c]].suit;
              if (sA !== sB && sB !== sC && sA !== sC) {
                addCand3([idxs[a], idxs[b], idxs[c]], 'SET');
              }
            }
          }
        }
      }
      if (k >= 2 && jokerIdxs.length > 0) {
        for (let a = 0; a < k; a++) {
          for (let b = a + 1; b < k; b++) {
            if (cards[idxs[a]].suit !== cards[idxs[b]].suit) {
              for (const ji of jokerIdxs) addCand3([idxs[a], idxs[b], ji], 'SET');
            }
          }
        }
      }
    }
  }

  // 3) Kandidat MIXED_SEQ (3 kartu urut beda simbol dalam jalur yang sama — khusus J..K di gambar)
  if (settings.allowMixedSuitSeq) {
    for (const track of [TRACK_NUM, TRACK_FACE_3]) {
      const byRank = new Map<number, number[]>();
      for (const i of natIdxs) {
        const r = getRankOnTrack(cards[i].rank, track);
        if (r !== null) {
          let list = byRank.get(r);
          if (!list) {
            list = [];
            byRank.set(r, list);
          }
          list.push(i);
        }
      }
      // 3 kartu natural berurutan (r, r+1, r+2)
      for (let r = track.min; r <= track.max - 2; r++) {
        const l0 = byRank.get(r);
        const l1 = byRank.get(r + 1);
        const l2 = byRank.get(r + 2);
        if (l0 && l1 && l2) {
          for (const i0 of l0) {
            for (const i1 of l1) {
              for (const i2 of l2) {
                const sameS =
                  cards[i0].suit === cards[i1].suit && cards[i1].suit === cards[i2].suit;
                if (!sameS) addCand3([i0, i1, i2], 'MIXED_SEQ');
              }
            }
          }
        }
      }
      // 2 kartu natural dalam rentang <= 3 + 1 Joker
      if (jokerIdxs.length > 0) {
        for (let r = track.min; r <= track.max - 1; r++) {
          const l0 = byRank.get(r);
          if (!l0) continue;
          for (const step of [1, 2]) {
            if (r + step > track.max) continue;
            const l1 = byRank.get(r + step);
            if (!l1) continue;
            for (const i0 of l0) {
              for (const i1 of l1) {
                if (cards[i0].suit !== cards[i1].suit) {
                  for (const ji of jokerIdxs) addCand3([i0, i1, ji], 'MIXED_SEQ');
                }
              }
            }
          }
        }
      }
    }
  }

  const cand3List = Array.from(cand3Map.values()).sort((a, b) => {
    if (PRIO[b.kind] !== PRIO[a.kind]) return PRIO[b.kind] - PRIO[a.kind];
    return b.pts - a.pts;
  });

  const totalPts = cards.reduce((s, c) => s + getCardPoints(c), 0);
  let bestScore = -1e9;
  let bestPicked4: Candidate4 | null = null;
  let bestPicked3: Candidate3[] = [];
  let nodes = 0;
  const MAX_NODES = 16000;

  function scoreChoice(p4: Candidate4 | null, p3Arr: Candidate3[]): number {
    const hasP4 = p4 !== null;
    let pure3C = 0;
    let validPts = hasP4 ? p4.pts : 0;
    let usedCount = hasP4 ? 4 : 0;

    for (const c3 of p3Arr) {
      if (c3.kind === 'PURE_3') pure3C++;
      validPts += c3.pts;
      usedCount += 3;
    }

    const hasP3 = pure3C >= 1;
    const has3Threes = p3Arr.length === 3;
    const canWin = n === 13 && hasP4 && hasP3 && has3Threes && usedCount === 13;
    const deadwood = Math.min(80, hasP4 || hasP3 ? totalPts - validPts : totalPts);

    let sc = 0;
    if (canWin) sc += 2000000;
    if (hasP4) sc += 12000;
    if (hasP3) sc += 8000;
    sc += p3Arr.length * 1600;
    sc += pure3C * 450;
    sc -= deadwood * 45;
    sc += validPts * 6;
    return sc;
  }

  function dfs3(startIdx: number, usedMask: number, p4: Candidate4 | null, chosen3: Candidate3[]): void {
    if (++nodes > MAX_NODES || bestScore >= 2000000) return;

    const sc = scoreChoice(p4, chosen3);
    if (sc > bestScore) {
      bestScore = sc;
      bestPicked4 = p4;
      bestPicked3 = [...chosen3];
      if (bestScore >= 2000000) return;
    }

    if (chosen3.length === 3) return;

    for (let i = startIdx; i < cand3List.length; i++) {
      const c3 = cand3List[i];
      if ((usedMask & c3.mask) === 0) {
        chosen3.push(c3);
        dfs3(i + 1, usedMask | c3.mask, p4, chosen3);
        chosen3.pop();
        if (nodes > MAX_NODES || bestScore >= 2000000) return;
      }
    }
  }

  for (const p4 of pure4List) {
    dfs3(0, p4.mask, p4, []);
    if (bestScore >= 2000000) break;
  }
  if (bestScore < 2000000) {
    dfs3(0, 0, null, []);
  }

  // Rangkai grup hasil: PURE_4 -> PURE_3 -> IMPURE_3 -> Sisa
  const groups: Card[][] = [];
  let usedMask = 0;
  if (bestPicked4) {
    const p4 = bestPicked4 as Candidate4;
    usedMask |= p4.mask;
    groups.push(orderValidGroup(p4.idxs.map((i) => cards[i]), settings));
  }
  const sorted3 = [...bestPicked3].sort((a, b) => PRIO[b.kind] - PRIO[a.kind]);
  for (const c3 of sorted3) {
    usedMask |= c3.mask;
    groups.push(orderValidGroup(c3.idxs.map((i) => cards[i]), settings));
  }

  const leftovers: Card[] = [];
  for (let i = 0; i < n; i++) {
    if ((usedMask & (1 << i)) === 0) leftovers.push(cards[i]);
  }

  if (leftovers.length > 0) {
    leftovers.sort((a, b) => {
      if (a.isJoker !== b.isJoker) return a.isJoker ? 1 : -1;
      if (a.suit !== b.suit) {
        return SUITS.indexOf(a.suit as NormalSuit) - SUITS.indexOf(b.suit as NormalSuit);
      }
      return a.rank - b.rank;
    });

    if (groups.length === 0) {
      const bySuit: Record<Suit, Card[]> = { S: [], H: [], C: [], D: [], JOKER: [] };
      for (const c of leftovers) bySuit[c.isJoker ? 'JOKER' : c.suit].push(c);
      for (const s of SUITS) if (bySuit[s].length) groups.push(bySuit[s]);
      if (bySuit.JOKER.length) groups.push(bySuit.JOKER);
    } else if (leftovers.length > 5) {
      const half = Math.ceil(leftovers.length / 2);
      groups.push(leftovers.slice(0, half));
      groups.push(leftovers.slice(half));
    } else {
      groups.push(leftovers);
    }
  }

  return { groups, evaluation: evaluateHandGroups(groups, settings) };
}

export interface DeclareValidationResult {
  canDeclare: boolean;
  closingCardValid: boolean;
  evaluation: HandEvaluation;
  reasons: string[];
}

/**
 * Mengevaluasi apakah pemain/bot boleh Tutup & Menang dengan kartu ke-14 `finishCardId`:
 * 1) Kartu penutup WAJIB As (rank 14) atau Joker.
 * 2) 13 kartu sisanya WAJIB valid formasi 4+3+3+3 (4 Dasar Murni + min. 1 Tiga Dasar Murni + total 3 Tiga Dasar).
 */
export function canDeclareWithCard(
  groups: readonly (readonly Card[])[],
  finishCardId: string,
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): DeclareValidationResult {
  let finishCard: Card | undefined;
  for (const g of groups) {
    const found = g.find((c) => c.id === finishCardId);
    if (found) {
      finishCard = found;
      break;
    }
  }

  const closingCardValid = isValidClosingCard(finishCard);
  const remGroups = groups
    .map((g) => g.filter((c) => c.id !== finishCardId))
    .filter((g) => g.length > 0);
  const simEval = evaluateHandGroups(remGroups, settings);
  const reasons: string[] = [];

  if (!closingCardValid) {
    reasons.push('Ditolak: Menutup permainan WAJIB memakai kartu As (A) atau Joker!');
  }

  if (!simEval.canDeclare) {
    if (simEval.pure4Count === 0) {
      reasons.push('Belum ada 1 grup 4 Dasar Murni (4 kartu urut & simbol sama tanpa Joker).');
    } else if (simEval.pure4Count > 1) {
      reasons.push(
        `Ada ${simEval.pure4Count} grup 4 Dasar (wajib tepat 1 grup 4 Dasar + 3 grup 3 Dasar).`
      );
    }
    if (simEval.pure3Count < 1) {
      reasons.push(
        'Belum ada minimal 1 grup 3 Dasar Murni (wajib punya 3 Dasar Murni meski 4 Dasar sudah murni).'
      );
    }
    if (simEval.total3Count !== 3) {
      reasons.push(`Jumlah grup 3 Dasar baru ${simEval.total3Count}/3.`);
    }
    if (!simEval.allValid) {
      const errs = [
        ...new Set(simEval.groupEvals.filter((e) => !e.valid && e.reason).map((e) => e.reason)),
      ];
      reasons.push(`Masih ada grup belum valid${errs.length ? ': ' + errs.join('; ') : ''}.`);
    }
  }

  return {
    canDeclare: closingCardValid && simEval.canDeclare,
    closingCardValid,
    evaluation: simEval,
    reasons,
  };
}

/**
 * Mengembalikan alasan spesifik jika 14 kartu belum bisa Tutup & Menang.
 */
export function getInvalidDeclareReasons(
  groups: readonly (readonly Card[])[],
  finishCardId: string,
  settings: GameRuleSettings = DEFAULT_RULE_SETTINGS
): DeclareValidationResult {
  return canDeclareWithCard(groups, finishCardId, settings);
}
