import { useCallback, useEffect, useRef, useState } from 'react';
import { HYPE_PAPER_SHORT, STORAGE_KEYS } from '../lib/constants';
import {
  applyHypeShortTick,
  applyManualClose,
  applyOpenPaperShort,
  createInitialHypeShortState,
  shortUnrealizedPnl,
} from '../lib/hypePaperShort';
import { fetchHyperliquidMark } from '../lib/prices';
import { loadJson, saveJson } from '../lib/storage';
import type { PaperHypeShortState } from '../types';

export function useHypePaperShort() {
  const [state, setState] = useState<PaperHypeShortState>(() =>
    loadJson(STORAGE_KEYS.hypeShort, createInitialHypeShortState()),
  );
  const stateRef = useRef(state);
  const ticking = useRef(false);
  stateRef.current = state;

  useEffect(() => {
    saveJson(STORAGE_KEYS.hypeShort, state);
  }, [state]);

  const tick = useCallback(async () => {
    if (ticking.current) return;
    ticking.current = true;
    try {
      const mark = await fetchHyperliquidMark(HYPE_PAPER_SHORT.coin);
      setState((prev) => {
        const withTick = applyHypeShortTick(prev, mark.markPx);
        return {
          ...withTick,
          lastMarkUsd: mark.markPx,
          lastMidUsd: mark.midPx ?? undefined,
          lastChange24hPct: mark.change24hPct ?? undefined,
          lastFunding: mark.funding ?? undefined,
          lastTickAt: mark.timestamp,
          lastError: undefined,
        };
      });
    } catch (err) {
      setState((prev) => ({
        ...prev,
        lastError: err instanceof Error ? err.message : 'Hyperliquid mark fetch failed',
        lastTickAt: Date.now(),
      }));
    } finally {
      ticking.current = false;
    }
  }, []);

  useEffect(() => {
    void tick();
    const id = window.setInterval(() => void tick(), HYPE_PAPER_SHORT.tickIntervalMs);
    return () => window.clearInterval(id);
  }, [tick]);

  const openShort = useCallback(() => {
    setState((prev) => {
      if (prev.position) return prev;
      const markUsd = prev.lastMarkUsd;
      if (!markUsd || markUsd <= 0) {
        return { ...prev, lastError: 'No live HYPE mark yet — wait for the next tick' };
      }
      return applyOpenPaperShort(prev, markUsd);
    });
  }, []);

  const closeShort = useCallback(() => {
    setState((prev) => {
      if (!prev.position) return prev;
      const markUsd = prev.lastMarkUsd;
      if (!markUsd || markUsd <= 0) {
        return { ...prev, lastError: 'No live HYPE mark to close against' };
      }
      return applyManualClose(prev, markUsd);
    });
  }, []);

  const position = state.position;
  const markUsd = state.lastMarkUsd;
  const unrealizedPnlUsd =
    position && markUsd && markUsd > 0
      ? shortUnrealizedPnl(position.entryUsd, markUsd, position.qty)
      : undefined;

  return {
    state,
    position,
    markUsd,
    unrealizedPnlUsd,
    openShort,
    closeShort,
    forceTick: tick,
  };
}
