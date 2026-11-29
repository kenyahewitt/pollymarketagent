import { HYPE_PAPER_SHORT } from './constants';
import type {
  PaperHypeShortFill,
  PaperHypeShortFillReason,
  PaperHypeShortPosition,
  PaperHypeShortState,
} from '../types';

function uid(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

export function createInitialHypeShortState(): PaperHypeShortState {
  return { position: null, fills: [] };
}

export function shortUnrealizedPnl(entryUsd: number, markUsd: number, qty: number): number {
  return (entryUsd - markUsd) * qty;
}

export function applyOpenPaperShort(
  state: PaperHypeShortState,
  markUsd: number,
): PaperHypeShortState {
  if (state.position) return state;
  if (!Number.isFinite(markUsd) || markUsd <= 0) return state;

  const qty = HYPE_PAPER_SHORT.qty;
  const notionalUsd = qty * markUsd;
  const position: PaperHypeShortPosition = {
    id: uid('hype_pos'),
    symbol: 'HYPE',
    venue: 'hyperliquid',
    side: 'short',
    mode: 'paper',
    qty,
    entryUsd: markUsd,
    notionalUsd,
    marginUsd: notionalUsd, // 1x isolated
    leverage: 1,
    marginType: 'isolated',
    stopLossUsd: HYPE_PAPER_SHORT.stopLossUsd,
    takeProfitUsd: HYPE_PAPER_SHORT.takeProfitUsd,
    openedAt: Date.now(),
  };
  const fill: PaperHypeShortFill = {
    id: uid('hype_fill'),
    symbol: 'HYPE',
    side: 'short',
    mode: 'paper',
    qty,
    priceUsd: markUsd,
    sizeUsd: notionalUsd,
    marginUsd: notionalUsd,
    reason: 'open',
    timestamp: Date.now(),
  };
  return {
    ...state,
    position,
    fills: [fill, ...state.fills].slice(0, 200),
    lastError: undefined,
  };
}

function closePosition(
  state: PaperHypeShortState,
  exitUsd: number,
  reason: Exclude<PaperHypeShortFillReason, 'open'>,
): PaperHypeShortState {
  const pos = state.position;
  if (!pos) return state;
  const pnlUsd = shortUnrealizedPnl(pos.entryUsd, exitUsd, pos.qty);
  const fill: PaperHypeShortFill = {
    id: uid('hype_fill'),
    symbol: 'HYPE',
    side: 'cover',
    mode: 'paper',
    qty: pos.qty,
    priceUsd: exitUsd,
    sizeUsd: pos.qty * exitUsd,
    pnlUsd,
    reason,
    timestamp: Date.now(),
  };
  return {
    ...state,
    position: null,
    fills: [fill, ...state.fills].slice(0, 200),
    lastError: undefined,
  };
}

export function applyManualClose(
  state: PaperHypeShortState,
  markUsd: number,
): PaperHypeShortState {
  if (!state.position || !Number.isFinite(markUsd) || markUsd <= 0) return state;
  return closePosition(state, markUsd, 'manual-close');
}

/**
 * Close at the configured SL/TP level, or at the mark if price has already
 * moved through the level (more conservative paper fill).
 */
export function applyHypeShortTick(
  state: PaperHypeShortState,
  markUsd: number,
): PaperHypeShortState {
  const pos = state.position;
  if (!pos || !Number.isFinite(markUsd) || markUsd <= 0) return state;

  if (markUsd >= pos.stopLossUsd) {
    const exit = Math.max(markUsd, pos.stopLossUsd);
    return closePosition(state, exit, 'stop-loss');
  }
  if (markUsd <= pos.takeProfitUsd) {
    const exit = Math.min(markUsd, pos.takeProfitUsd);
    return closePosition(state, exit, 'take-profit');
  }
  return state;
}
