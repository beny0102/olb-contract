import type { Event } from "@olb/contract/types";
import { appliedEvents, isKnownEvent, type StoredEvent } from "./events.js";
import {
  applyEvent,
  ballInPlayOuts,
  foldGame,
  initialState,
  type GameState,
  type TeamSide,
} from "./fold.js";

/** Event types that are bookkeeping, not plays a scorekeeper can take back. */
export const STRUCTURAL_EVENT_TYPES: ReadonlySet<string> = new Set([
  "game.start",
  "game.end",
  "game.suspend",
  "game.resume",
  "lineup.set",
  "amendment",
  "ejection",
  "discrepancy",
  "note",
]);

/** Completed plate appearances in the applied log, both sides together. */
export function countPlateAppearances(events: readonly StoredEvent[]): number {
  const state = foldGame(events);
  return state.plateAppearances.home + state.plateAppearances.away;
}

/** The batter at the plate, or null before the lineups arrive. */
export function currentBatter(source: readonly StoredEvent[] | GameState): string | null {
  return Array.isArray(source) ? foldGame(source).batter : (source as GameState).batter;
}

/** The pitcher on the mound for the fielding side. */
export function currentPitcher(source: readonly StoredEvent[] | GameState): string | null {
  return Array.isArray(source) ? foldGame(source).pitcher : (source as GameState).pitcher;
}

/** Plate appearances completed by one side; the batting pointer index is this modulo the lineup length. */
export function plateAppearancesFor(state: GameState, side: TeamSide): number {
  return state.plateAppearances[side];
}

/**
 * Outs the event adds to the half inning, including a batter out with no
 * fielder credit and the third out (the fold caps its own live counter at two
 * because a half only ends on `inning.end`).
 */
export function outsAdded(state: GameState, event: Event): number {
  switch (event.type) {
    case "pitch": {
      const { call } = event.payload;
      const struckOut =
        (call === "C" || call === "S" || call === "Q" || call === "T") &&
        state.count.strikes >= 2;
      return struckOut ? 1 : 0;
    }
    case "ball_in_play":
      return ballInPlayOuts(event.payload);
    case "runner":
      return event.payload.out ? 1 : 0;
    case "interference":
      // The batter is awarded first base; no out is recorded.
      return 0;
    default:
      return 0;
  }
}

/** The next pitch number for the log: every applied pitch, plus this one. */
export function nextPitchNumber(events: readonly StoredEvent[]): number {
  return appliedEvents(events).filter((event) => event.type === "pitch").length + 1;
}

/** Alias kept for the scorer's current naming. */
export const nextPitchNo = nextPitchNumber;

function previousUndoable(applied: readonly StoredEvent[], before: number): number {
  for (let index = before - 1; index >= 0; index -= 1) {
    const event = applied[index];
    if (!event || !isKnownEvent(event) || STRUCTURAL_EVENT_TYPES.has(event.type)) continue;
    return index;
  }
  return -1;
}

/** Whether the applied log has a play Undo may take back. */
export function canUndo(events: readonly StoredEvent[]): boolean {
  const applied = appliedEvents(events);
  return previousUndoable(applied, applied.length) !== -1;
}

/** The last event Undo may void, or null when there is none. */
export function lastUndoable(events: readonly StoredEvent[]): Event | null {
  const applied = appliedEvents(events);
  const index = previousUndoable(applied, applied.length);
  const event = index === -1 ? null : applied[index];
  return event && isKnownEvent(event) ? event : null;
}

/**
 * The events one Undo tap takes back. Normally the last play. When the last
 * event is the `inning.end` that follows a third out, the tap also voids the
 * out, so the half returns with two outs and the same batter instead of
 * leaving a dead third out in the log.
 */
export function undoTargets(events: readonly StoredEvent[]): Event[] {
  const applied = appliedEvents(events);
  const index = previousUndoable(applied, applied.length);
  const last = index === -1 ? null : applied[index];
  if (!last || !isKnownEvent(last)) return [];

  if (last.type !== "inning.end") return [last];

  const previousIndex = previousUndoable(applied, index);
  const previous = previousIndex === -1 ? null : applied[previousIndex];
  if (!previous || !isKnownEvent(previous)) return [last];

  const before = applied
    .slice(0, previousIndex)
    .filter(isKnownEvent)
    .reduce(applyEvent, initialState);
  return before.outs + outsAdded(before, previous) >= 3
    ? [last, previous]
    : [last];
}

/** Fold helper for callers that hold a raw log. */
export function stateAfter(events: readonly StoredEvent[]): GameState {
  return foldGame(events);
}

/** The live half's runs from the projection (additive fold field). */
export function runsThisHalf(state: GameState): number {
  return state.runsThisHalf;
}
