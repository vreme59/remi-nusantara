import { useCallback, useEffect, useRef, useState } from 'react';
import { Card } from '@shared/types';
import { useGameStore } from '../store/gameStore';
import { SoundFX } from '../utils/soundFX';
import { Haptics } from '../utils/haptics';

export type DragSourceKind = 'hand' | 'discard-top' | 'deck-top';

export interface ActiveDragMeta {
  source: DragSourceKind;
  card?: Card;
  faceDown: boolean;
  cardId: string;
  width: number;
  height: number;
}

interface CachedCardRect {
  cardId: string;
  animEl: HTMLElement | null;
  midX: number;
  left: number;
  right: number;
  top: number;
  height: number;
}

interface CachedPodRect {
  groupIdx: number;
  el: HTMLElement;
  left: number;
  right: number;
  top: number;
  bottom: number;
  cx: number;
  cy: number;
  cards: CachedCardRect[];
}

interface CachedRects {
  finish: { el: HTMLElement; left: number; right: number; top: number; bottom: number } | null;
  discard: { el: HTMLElement; left: number; right: number; top: number; bottom: number } | null;
  newGroup: { el: HTMLElement; left: number; right: number; top: number; bottom: number } | null;
  handArea: { left: number; right: number; top: number; bottom: number } | null;
  pods: CachedPodRect[];
}

type InternalDropTarget =
  | { kind: 'group'; groupIdx: number; insertIdx: number; lineX: number; lineY: number; lineH: number }
  | { kind: 'new-group' }
  | { kind: 'discard' }
  | { kind: 'finish' }
  | null;

const DRAG_THRESHOLD_PX = 6;

function inPadRect(
  x: number,
  y: number,
  r: { left: number; right: number; top: number; bottom: number },
  padX = 0,
  padY = 0
): boolean {
  return x >= r.left - padX && x <= r.right + padX && y >= r.top - padY && y <= r.bottom + padY;
}

function snapshotAllRects(): CachedRects {
  const finishEl = document.querySelector<HTMLElement>('[data-drop-zone="finish"]');
  const finishR = finishEl?.getBoundingClientRect();

  const discardEl = document.querySelector<HTMLElement>('[data-drop-zone="discard"]');
  const discardR = discardEl?.getBoundingClientRect();

  const newGrpEl = document.querySelector<HTMLElement>('[data-drop-zone="new-group"]');
  const newGrpR = newGrpEl?.getBoundingClientRect();

  const handEl = document.querySelector<HTMLElement>('[data-hand-area="true"]');
  const handR = handEl?.getBoundingClientRect();

  const podEls = Array.from(document.querySelectorAll<HTMLElement>('[data-group-idx]'));
  const pods: CachedPodRect[] = podEls.map((el) => {
    const r = el.getBoundingClientRect();
    const cardEls = Array.from(el.querySelectorAll<HTMLElement>('[data-hand-card-id]'));
    const cards: CachedCardRect[] = cardEls.map((cel) => {
      const cr = cel.getBoundingClientRect();
      return {
        cardId: cel.dataset.handCardId || '',
        animEl: cel.querySelector<HTMLElement>('.hand-card-anim'),
        midX: cr.left + cr.width * 0.5,
        left: cr.left,
        right: cr.right,
        top: cr.top,
        height: cr.height,
      };
    });
    return {
      groupIdx: parseInt(el.dataset.groupIdx || '0', 10),
      el,
      left: r.left,
      right: r.right,
      top: r.top,
      bottom: r.bottom,
      cx: (r.left + r.right) * 0.5,
      cy: (r.top + r.bottom) * 0.5,
      cards,
    };
  });

  return {
    finish: finishEl && finishR ? { el: finishEl, left: finishR.left, right: finishR.right, top: finishR.top, bottom: finishR.bottom } : null,
    discard: discardEl && discardR ? { el: discardEl, left: discardR.left, right: discardR.right, top: discardR.top, bottom: discardR.bottom } : null,
    newGroup: newGrpEl && newGrpR ? { el: newGrpEl, left: newGrpR.left, right: newGrpR.right, top: newGrpR.top, bottom: newGrpR.bottom } : null,
    handArea: handR ? { left: handR.left, right: handR.right, top: handR.top, bottom: handR.bottom } : null,
    pods,
  };
}

export function useCardDrag() {
  // HANYA berubah sekali saat drag mulai dan sekali saat drag selesai (0 re-render selama pointermove!)
  const [activeDragMeta, setActiveDragMeta] = useState<ActiveDragMeta | null>(null);

  const ghostRef = useRef<HTMLDivElement | null>(null);
  const lineRef = useRef<HTMLDivElement | null>(null);

  const sessionRef = useRef<{
    active: boolean;
    isDragging: boolean;
    pointerId: number;
    source: DragSourceKind;
    card?: Card;
    faceDown: boolean;
    cardId: string;
    sourceEl: HTMLElement | null;
    startX: number;
    startY: number;
    offsetX: number;
    offsetY: number;
    width: number;
    height: number;
    lastX: number;
    lastY: number;
    lastTime: number;
    latestX: number;
    latestY: number;
    vx: number;
    vy: number;
    rects: CachedRects | null;
    dropTarget: InternalDropTarget;
    lastGapKey: string | null;
    activePod: CachedPodRect | null;
    rafId: number | null;
  } | null>(null);

  const clearDOMDragVisuals = useCallback((sess: NonNullable<typeof sessionRef.current>) => {
    if (sess.sourceEl) {
      sess.sourceEl.classList.remove('is-dragging-source');
    }
    if (sess.rects) {
      sess.rects.finish?.el.classList.remove('drop-zone-finish-active');
      sess.rects.discard?.el.classList.remove('drop-zone-discard-active');
      sess.rects.newGroup?.el.classList.remove('drop-zone-newgrp-active');
      for (const pod of sess.rects.pods) {
        pod.el.classList.remove('drop-pod-active');
        for (const c of pod.cards) {
          if (c.animEl) c.animEl.style.transform = '';
        }
      }
    }
    if (ghostRef.current) {
      ghostRef.current.style.display = 'none';
      ghostRef.current.style.transform = '';
    }
    if (lineRef.current) {
      lineRef.current.style.display = 'none';
    }
  }, []);

  const computeDropTargetFast = useCallback(
    (
      clientX: number,
      clientY: number,
      source: DragSourceKind,
      draggedCardId: string,
      rects: CachedRects
    ): InternalDropTarget => {
      const state = useGameStore.getState();
      const canPlayerDiscardNow =
        source === 'hand' && state.turn === 'player' && state.phase === 'discard';

      if (canPlayerDiscardNow) {
        if (rects.finish && inPadRect(clientX, clientY, rects.finish, 12, 12)) {
          return { kind: 'finish' };
        }
        if (rects.discard && inPadRect(clientX, clientY, rects.discard, 14, 14)) {
          return { kind: 'discard' };
        }
      }

      if (rects.newGroup && inPadRect(clientX, clientY, rects.newGroup, 10, 10)) {
        return { kind: 'new-group' };
      }

      let matchedPod: CachedPodRect | null = null;
      let bestDist = Infinity;

      for (const pod of rects.pods) {
        if (inPadRect(clientX, clientY, pod, 12, 16)) {
          const dist = Math.hypot(clientX - pod.cx, clientY - pod.cy);
          if (dist < bestDist) {
            bestDist = dist;
            matchedPod = pod;
          }
        }
      }

      if (!matchedPod) return null;

      const cardList = matchedPod.cards;
      let insertIdx = cardList.length;
      for (let i = 0; i < cardList.length; i++) {
        if (clientX < cardList[i].midX) {
          insertIdx = i;
          break;
        }
      }

      let lineX = clientX;
      let lineY = matchedPod.top + 12;
      let lineH = 72;

      if (cardList.length > 0) {
        const refCard = cardList[Math.min(insertIdx, cardList.length - 1)];
        lineY = refCard.top;
        lineH = refCard.height;
        if (insertIdx === 0) {
          lineX = cardList[0].left - 3;
        } else if (insertIdx >= cardList.length) {
          lineX = cardList[cardList.length - 1].right + 2;
        } else {
          const targetCard = cardList[insertIdx];
          if (targetCard.cardId === draggedCardId && insertIdx > 0) {
            lineX = cardList[insertIdx - 1].right;
          } else {
            lineX = targetCard.left - 2;
          }
        }
      }

      return { kind: 'group', groupIdx: matchedPod.groupIdx, insertIdx, lineX, lineY, lineH };
    },
    []
  );

  const applyDOMFrame = useCallback(() => {
    const sess = sessionRef.current;
    if (!sess || !sess.active || !sess.isDragging) return;
    sess.rafId = null;

    const x = sess.latestX;
    const y = sess.latestY;

    // 1) Gerakkan ghost card murni dengan translate3d GPU (0 React state!)
    if (ghostRef.current) {
      const gx = x - sess.offsetX;
      const gy = y - sess.offsetY;
      ghostRef.current.style.display = 'block';
      ghostRef.current.style.transform = `translate3d(${gx}px, ${gy}px, 0) rotate(2.5deg) scale(1.06)`;
    }

    if (!sess.rects) return;

    // 2) Hit-test menggunakan cached rects (0 layout thrashing!)
    const nextTarget = computeDropTargetFast(x, y, sess.source, sess.cardId, sess.rects);
    sess.dropTarget = nextTarget;

    const gapKey =
      nextTarget?.kind === 'group'
        ? `g-${nextTarget.groupIdx}-${nextTarget.insertIdx}`
        : nextTarget?.kind ?? null;

    if (gapKey !== sess.lastGapKey) {
      sess.lastGapKey = gapKey;

      // Bersihkan highlight lama
      sess.rects.finish?.el.classList.remove('drop-zone-finish-active');
      sess.rects.discard?.el.classList.remove('drop-zone-discard-active');
      sess.rects.newGroup?.el.classList.remove('drop-zone-newgrp-active');

      if (sess.activePod && (nextTarget?.kind !== 'group' || sess.activePod.groupIdx !== nextTarget.groupIdx)) {
        sess.activePod.el.classList.remove('drop-pod-active');
        for (const c of sess.activePod.cards) {
          if (c.animEl) c.animEl.style.transform = '';
        }
        sess.activePod = null;
      }

      if (nextTarget?.kind === 'finish') {
        sess.rects.finish?.el.classList.add('drop-zone-finish-active');
        if (lineRef.current) lineRef.current.style.display = 'none';
      } else if (nextTarget?.kind === 'discard') {
        sess.rects.discard?.el.classList.add('drop-zone-discard-active');
        if (lineRef.current) lineRef.current.style.display = 'none';
      } else if (nextTarget?.kind === 'new-group') {
        sess.rects.newGroup?.el.classList.add('drop-zone-newgrp-active');
        if (lineRef.current) lineRef.current.style.display = 'none';
      } else if (nextTarget?.kind === 'group') {
        const pod = sess.rects.pods.find((p) => p.groupIdx === nextTarget.groupIdx) || null;
        if (pod) {
          sess.activePod = pod;
          pod.el.classList.add('drop-pod-active');
          for (let i = 0; i < pod.cards.length; i++) {
            const c = pod.cards[i];
            if (!c.animEl) continue;
            const shiftX = i >= nextTarget.insertIdx ? 12 : -4;
            c.animEl.style.transform = `translate3d(${shiftX}px, 0, 0)`;
          }
        }
        if (lineRef.current) {
          lineRef.current.style.display = 'block';
          lineRef.current.style.height = `${Math.round(nextTarget.lineH)}px`;
          lineRef.current.style.transform = `translate3d(${Math.round(nextTarget.lineX)}px, ${Math.round(nextTarget.lineY)}px, 0)`;
        }
      } else {
        if (lineRef.current) lineRef.current.style.display = 'none';
      }

      if (nextTarget) {
        SoundFX.slide();
        if (nextTarget.kind === 'group' || nextTarget.kind === 'new-group') {
          Haptics.tap();
        }
      }
    }
  }, [computeDropTargetFast]);

  const startPointerTracking = useCallback(
    (
      e: React.PointerEvent<HTMLElement>,
      opts: { source: DragSourceKind; card?: Card; faceDown?: boolean; cardId: string }
    ) => {
      const store = useGameStore.getState();
      if (store.phase === 'round_over') return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;

      e.preventDefault();
      e.stopPropagation();

      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      const now = performance.now();

      sessionRef.current = {
        active: true,
        isDragging: false,
        pointerId: e.pointerId,
        source: opts.source,
        card: opts.card,
        faceDown: Boolean(opts.faceDown),
        cardId: opts.cardId,
        sourceEl: el,
        startX: e.clientX,
        startY: e.clientY,
        offsetX: e.clientX - rect.left,
        offsetY: e.clientY - rect.top,
        width: rect.width,
        height: rect.height,
        lastX: e.clientX,
        lastY: e.clientY,
        lastTime: now,
        latestX: e.clientX,
        latestY: e.clientY,
        vx: 0,
        vy: 0,
        rects: null,
        dropTarget: null,
        lastGapKey: null,
        activePod: null,
        rafId: null,
      };
    },
    []
  );

  useEffect(() => {
    const handlePointerMove = (e: PointerEvent) => {
      const sess = sessionRef.current;
      if (!sess || !sess.active || e.pointerId !== sess.pointerId) return;

      const dx = e.clientX - sess.startX;
      const dy = e.clientY - sess.startY;

      if (!sess.isDragging) {
        if (Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;

        const store = useGameStore.getState();
        if (
          (sess.source === 'deck-top' || sess.source === 'discard-top') &&
          (store.turn !== 'player' || store.phase !== 'draw')
        ) {
          return;
        }
        const activeDeckCount =
          store.mode === 'online' ? (store.onlineView?.deckCount ?? 0) : store.deck.length;
        if (sess.source === 'deck-top' && activeDeckCount === 0 && store.discardPile.length <= 1) {
          return;
        }
        if (sess.source === 'discard-top' && store.discardPile.length === 0) {
          return;
        }

        sess.isDragging = true;
        sess.rects = snapshotAllRects();
        if (sess.sourceEl && (sess.source === 'hand' || sess.source === 'discard-top')) {
          sess.sourceEl.classList.add('is-dragging-source');
        }
        store.clearSelection();
        SoundFX.tap();

        // Mount ghost card 1x saja di awal drag
        setActiveDragMeta({
          source: sess.source,
          card: sess.card,
          faceDown: sess.faceDown,
          cardId: sess.cardId,
          width: sess.width,
          height: sess.height,
        });
      }

      const now = performance.now();
      const dt = Math.max(1, now - sess.lastTime);
      sess.vx = (e.clientX - sess.lastX) / dt;
      sess.vy = (e.clientY - sess.lastY) / dt;
      sess.lastX = e.clientX;
      sess.lastY = e.clientY;
      sess.lastTime = now;
      sess.latestX = e.clientX;
      sess.latestY = e.clientY;

      if (sess.rafId === null) {
        sess.rafId = requestAnimationFrame(applyDOMFrame);
      }
    };

    const finishPointer = (e: PointerEvent, cancelled = false) => {
      const sess = sessionRef.current;
      if (!sess || !sess.active || e.pointerId !== sess.pointerId) return;

      if (sess.rafId !== null) {
        cancelAnimationFrame(sess.rafId);
        sess.rafId = null;
      }

      const wasDragging = sess.isDragging;
      // Evaluasi target terakhir memakai koordinat terbaru & cached rects
      const target =
        wasDragging && sess.rects
          ? computeDropTargetFast(e.clientX, e.clientY, sess.source, sess.cardId, sess.rects)
          : sess.dropTarget;
      const handAreaRect = sess.rects?.handArea ?? null;
      const source = sess.source;
      const cardId = sess.cardId;
      const dy = e.clientY - sess.startY;
      const vy = sess.vy;

      clearDOMDragVisuals(sess);
      sessionRef.current = null;
      if (wasDragging) {
        setActiveDragMeta(null);
      }

      if (cancelled) return;

      const store = useGameStore.getState();

      // Quick Tap (< 6px)
      if (!wasDragging) {
        if (source === 'hand') {
          store.tapCard(cardId);
        } else if (source === 'deck-top') {
          store.drawFromDeckToSlot();
        } else if (source === 'discard-top') {
          if (store.turn === 'player' && store.phase === 'draw') {
            store.drawFromDiscardToSlot();
          } else if (store.turn === 'player' && store.phase === 'discard' && store.selectedCardId) {
            store.discardCard(store.selectedCardId);
          }
        }
        return;
      }

      // Direct Drag-to-Group Draw (1 gerakan dari Buangan atau Dek Sisa)
      if (source === 'discard-top') {
        if (target?.kind === 'group') {
          store.drawFromDiscardToSlot(target.groupIdx, target.insertIdx, false);
        } else if (target?.kind === 'new-group') {
          store.drawFromDiscardToSlot(undefined, undefined, true);
        } else if (handAreaRect && inPadRect(e.clientX, e.clientY, handAreaRect, 10, 10)) {
          store.drawFromDiscardToSlot();
        }
        return;
      }

      if (source === 'deck-top') {
        if (target?.kind === 'group') {
          store.drawFromDeckToSlot(target.groupIdx, target.insertIdx, false);
        } else if (target?.kind === 'new-group') {
          store.drawFromDeckToSlot(undefined, undefined, true);
        } else if (handAreaRect && inPadRect(e.clientX, e.clientY, handAreaRect, 10, 10)) {
          store.drawFromDeckToSlot();
        }
        return;
      }

      // Drag dari Kartu Tangan
      if (target?.kind === 'finish') {
        store.attemptDeclare(cardId);
        return;
      }
      if (target?.kind === 'discard') {
        store.discardCard(cardId);
        return;
      }
      if (target?.kind === 'new-group') {
        store.moveCardToNewGroup(cardId);
        return;
      }
      if (target?.kind === 'group') {
        store.moveCardToGroupAtIndex(cardId, target.groupIdx, target.insertIdx);
        return;
      }

      // Flick-Up Discard
      if (store.turn === 'player' && store.phase === 'discard') {
        const handTop = handAreaRect ? handAreaRect.top : window.innerHeight * 0.55;
        const isAboveHand = e.clientY < handTop - 16;
        const isFlickUp = (vy < -0.48 && dy < -48) || (dy < -85 && isAboveHand);
        if (isAboveHand && isFlickUp) {
          store.discardCard(cardId);
        }
      }
    };

    const onUp = (e: PointerEvent) => finishPointer(e, false);
    const onCancel = (e: PointerEvent) => finishPointer(e, true);
    const onBlur = () => {
      const sess = sessionRef.current;
      if (sess) {
        if (sess.rafId !== null) cancelAnimationFrame(sess.rafId);
        clearDOMDragVisuals(sess);
        sessionRef.current = null;
        setActiveDragMeta(null);
      }
    };

    window.addEventListener('pointermove', handlePointerMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onCancel);
    window.addEventListener('blur', onBlur);

    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onCancel);
      window.removeEventListener('blur', onBlur);
    };
  }, [applyDOMFrame, clearDOMDragVisuals, computeDropTargetFast]);

  return {
    activeDragMeta,
    ghostRef,
    lineRef,
    startPointerTracking,
  };
}
