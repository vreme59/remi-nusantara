import { Card, GameRuleSettings } from '@shared/types';
import { decideBotDiscard, decideBotDraw } from '@shared/botAI';
import { findBestGrouping } from '@shared/validator';

type BotWorkerRequest =
  | {
      id: number;
      type: 'DRAW';
      payload: { botCards: Card[]; topDiscard: Card | null; settings: GameRuleSettings };
    }
  | {
      id: number;
      type: 'DISCARD';
      payload: { botCards14: Card[]; justTakenId: string | null; settings: GameRuleSettings };
    }
  | {
      id: number;
      type: 'BEST_GROUPING';
      payload: { cards: Card[]; settings: GameRuleSettings };
    };

self.onmessage = (event: MessageEvent<BotWorkerRequest>) => {
  const msg = event.data;
  try {
    if (msg.type === 'DRAW') {
      const result = decideBotDraw(msg.payload.botCards, msg.payload.topDiscard, msg.payload.settings);
      self.postMessage({ id: msg.id, result });
    } else if (msg.type === 'DISCARD') {
      const result = decideBotDiscard(
        msg.payload.botCards14,
        msg.payload.justTakenId,
        msg.payload.settings
      );
      self.postMessage({ id: msg.id, result });
    } else if (msg.type === 'BEST_GROUPING') {
      const result = findBestGrouping(msg.payload.cards, msg.payload.settings);
      self.postMessage({ id: msg.id, result });
    }
  } catch (err) {
    self.postMessage({ id: msg.id, error: String(err) });
  }
};
