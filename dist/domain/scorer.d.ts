import type { Event } from "@olb/contract/types";
import { type StoredEvent } from "./events.js";
import { type GameState, type TeamSide } from "./fold.js";
/** Event types that are bookkeeping, not plays a scorekeeper can take back. */
export declare const STRUCTURAL_EVENT_TYPES: ReadonlySet<string>;
/** Completed plate appearances in the applied log, both sides together. */
export declare function countPlateAppearances(events: readonly StoredEvent[]): number;
/** The batter at the plate, or null before the lineups arrive. */
export declare function currentBatter(source: readonly StoredEvent[] | GameState): string | null;
/** The pitcher on the mound for the fielding side. */
export declare function currentPitcher(source: readonly StoredEvent[] | GameState): string | null;
/** Plate appearances completed by one side; the batting pointer index is this modulo the lineup length. */
export declare function plateAppearancesFor(state: GameState, side: TeamSide): number;
/**
 * Outs the event adds to the half inning, including a batter out with no
 * fielder credit and the third out (the fold caps its own live counter at two
 * because a half only ends on `inning.end`).
 */
export declare function outsAdded(state: GameState, event: Event): number;
/** The next pitch number for the log: every applied pitch, plus this one. */
export declare function nextPitchNumber(events: readonly StoredEvent[]): number;
/** Alias kept for the scorer's current naming. */
export declare const nextPitchNo: typeof nextPitchNumber;
/** Whether the applied log has a play Undo may take back. */
export declare function canUndo(events: readonly StoredEvent[]): boolean;
/** The last event Undo may void, or null when there is none. */
export declare function lastUndoable(events: readonly StoredEvent[]): Event | null;
/**
 * The events one Undo tap takes back. Normally the last play. When the last
 * event is the `inning.end` that follows a third out, the tap also voids the
 * out, so the half returns with two outs and the same batter instead of
 * leaving a dead third out in the log.
 */
export declare function undoTargets(events: readonly StoredEvent[]): Event[];
/** Fold helper for callers that hold a raw log. */
export declare function stateAfter(events: readonly StoredEvent[]): GameState;
/** The live half's runs from the projection (additive fold field). */
export declare function runsThisHalf(state: GameState): number;
