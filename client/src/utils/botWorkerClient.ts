import { BestGroupingResult, Card, GameRuleSettings } from '@shared/types';
import { BotDiscardDecision, decideBotDiscard, decideBotDraw } from '@shared/botAI';
import { findBestGrouping } from '@shared/validator';

let workerInstance: Worker | null = null;
let reqCounter = 1;
const pending = new Map<
  number,
  { resolve: (val: unknown) => void; reject: (err: unknown) => void }
>();

function getWorker(): Worker | null {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') return null;
  if (!workerInstance) {
    try {
      workerInstance = new Worker(new URL('../workers/botWorker.ts', import.meta.url), {
        type: 'module',
      });
      workerInstance.onmessage = (ev: MessageEvent<{ id: number; result?: unknown; error?: string }>) => {
        const entry = pending.get(ev.data.id);
        if (!entry) return;
        pending.delete(ev.data.id);
        if (ev.data.error) entry.reject(new Error(ev.data.error));
        else entry.resolve(ev.data.result);
      };
      workerInstance.onerror = () => {
        // Reject pending & fall back gracefully on next calls
        for (const [id, entry] of pending.entries()) {
          pending.delete(id);
          entry.reject(new Error('Bot worker error'));
        }
        workerInstance?.terminate();
        workerInstance = null;
      };
    } catch {
      return null;
    }
  }
  return workerInstance;
}

function callWorker<T>(type: string, payload: unknown, fallback: () => T): Promise<T> {
  const w = getWorker();
  if (!w) {
    return new Promise((resolve) => {
      setTimeout(() => resolve(fallback()), 0);
    });
  }
  const id = reqCounter++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as (v: unknown) => void,
      reject,
    });
    try {
      w.postMessage({ id, type, payload });
    } catch {
      pending.delete(id);
      setTimeout(() => resolve(fallback()), 0);
    }
  }).catch(() => fallback());
}

export function runBotDrawAsync(
  botCards: readonly Card[],
  topDiscard: Card | null,
  settings: GameRuleSettings
): Promise<'discard' | 'deck'> {
  return callWorker(
    'DRAW',
    { botCards, topDiscard, settings },
    () => decideBotDraw(botCards, topDiscard, settings)
  );
}

export function runBotDiscardAsync(
  botCards14: readonly Card[],
  justTakenId: string | null,
  settings: GameRuleSettings
): Promise<BotDiscardDecision> {
  return callWorker(
    'DISCARD',
    { botCards14, justTakenId, settings },
    () => decideBotDiscard(botCards14, justTakenId, settings)
  );
}

export function findBestGroupingAsync(
  cards: readonly Card[],
  settings: GameRuleSettings
): Promise<BestGroupingResult> {
  return callWorker(
    'BEST_GROUPING',
    { cards, settings },
    () => findBestGrouping(cards, settings)
  );
}
