export type NormalSuit = 'S' | 'H' | 'C' | 'D';
export type Suit = NormalSuit | 'JOKER';

/**
 * 0 = Joker
 * 2..10 = Jalur Angka (bersama As=1)
 * 11..14 = Jalur Gambar (J=11, Q=12, K=13, A=14)
 */
export type Rank = 0 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11 | 12 | 13 | 14;

export interface Card {
  id: string;
  suit: Suit;
  rank: Rank;
  isJoker: boolean;
}

export interface GameRuleSettings {
  useJokers: boolean;
  allowSets: boolean;
  allowMixedSuitSeq: boolean;
}

export const DEFAULT_RULE_SETTINGS: GameRuleSettings = {
  useJokers: true,
  allowSets: true,
  allowMixedSuitSeq: false,
};

export type GroupType = 'EMPTY' | 'PURE_4' | 'PURE_3' | 'IMPURE_3' | 'INVALID';
export type ImpureSubType = 'JOKER_SEQ' | 'SET' | 'MIXED_SEQ';

export interface GroupValidation {
  valid: boolean;
  type: GroupType;
  subType?: ImpureSubType;
  size?: 3 | 4;
  label: string;
  reason: string;
  points: number;
}

export interface HandEvaluation {
  groupEvals: GroupValidation[];
  pure4Count: number;
  pure3Count: number;
  total3Count: number;
  totalCards: number;
  allValid: boolean;
  hasPure4: boolean;
  hasPure3: boolean;
  hasThreeThrees: boolean;
  hasAnyPure: boolean;
  canDeclare: boolean;
  deadwoodPoints: number;
}

export interface BestGroupingResult {
  groups: Card[][];
  evaluation: HandEvaluation;
}

export type TurnOwner = 'player' | 'bot';
export type TurnPhase = 'draw' | 'discard' | 'round_over';

export type CardStyleMode = 'classic' | 'pro4';
export type CardBackTheme = 'red-gold' | 'batik-blue' | 'royal-black';
export type TableTheme = 'emerald' | 'wood' | 'vip-navy';

/**
 * Kontrak Multiplayer Online (Fase 2)
 */
export interface RoomSettings extends GameRuleSettings {
  maxPlayers: 2 | 3 | 4;
  turnDurationSec: number;
}

export const DEFAULT_ROOM_SETTINGS: RoomSettings = {
  ...DEFAULT_RULE_SETTINGS,
  maxPlayers: 2,
  turnDurationSec: 25,
};

export interface PlayerPublicInfo {
  id: string;
  name: string;
  avatarId: string;
  seatIndex: number;
  isHost: boolean;
  isBot: boolean;
  isConnected: boolean;
  isAutoBot: boolean;
  isMicOn?: boolean;
  cardCount: number;
  wins: number;
  totalDeadwood: number;
}

export interface RevealedHandSummary {
  groups: Card[][];
  roundDeadwood: number;
}

export interface ClientViewState {
  roomCode: string;
  status: 'lobby' | 'playing' | 'round_end';
  roundNumber: number;
  settings: RoomSettings;
  turnPlayerId: string;
  phase: 'draw' | 'discard';
  turnEndsAt: number;
  deckCount: number;
  discardPile: Card[];
  myPlayerId: string;
  myHand: Card[];
  justTakenDiscardId: string | null;
  lastActionText: string;
  players: PlayerPublicInfo[];
  rematchVotes: string[];
  roundWinnerId?: string;
  finishCard?: Card;
  revealedHands?: Record<string, RevealedHandSummary>;
}

export interface ErrorToastPayload {
  code: string;
  message: string;
}

export interface ActionAnimationPayload {
  type: 'DRAW_DECK' | 'DRAW_DISCARD' | 'DISCARD' | 'SHUFFLE' | 'WIN';
  actorId: string;
  card?: Card;
}

export interface ChatMessagePayload {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar: string;
  text: string;
  createdAt: number;
  isBot?: boolean;
}

export interface VoiceSignalPayload {
  fromPlayerId: string;
  toPlayerId: string;
  signalType: 'offer' | 'answer' | 'ice';
  data: unknown;
}

export interface SocialUserProfile {
  id: string;
  name: string;
  avatarId: string;
  isOnline: boolean;
  roomCode?: string | null;
  lastSeenAt: number;
}

export interface RecentCoPlayer extends SocialUserProfile {
  lastPlayedAt: number;
}

export interface DirectMessageItem {
  id: string;
  fromId: string;
  toId: string;
  fromName: string;
  fromAvatar: string;
  text: string;
  inviteRoomCode?: string | null;
  createdAt: number;
  read: boolean;
}

export interface SocialSyncState {
  myId: string;
  friends: SocialUserProfile[];
  incomingRequests: SocialUserProfile[];
  outgoingRequests: SocialUserProfile[];
  recentPlayers: RecentCoPlayer[];
  messagesByPeer: Record<string, DirectMessageItem[]>;
  unreadDmCount: number;
}

export interface SocialNotifyPayload {
  kind: 'FRIEND_REQUEST' | 'FRIEND_ACCEPTED' | 'DIRECT_MESSAGE' | 'MABAR_INVITE';
  fromUser: SocialUserProfile;
  message?: string;
  inviteRoomCode?: string | null;
}
