import type { BallInPlayPayload, FieldingPosition, RulesProfile } from "@olb/contract/types";
import { appliedEvents, isKnownEvent, isKnownEventType, type StoredEvent } from "./events.js";
export type GameStatus = "scheduled" | "live" | "final" | "suspended" | "forfeit";
export type HalfInning = "top" | "bottom";
export type TeamSide = "home" | "away";
export interface Count {
    balls: number;
    strikes: number;
}
export interface Bases {
    first: string | null;
    second: string | null;
    third: string | null;
}
export interface Score {
    home: number;
    away: number;
}
export interface LineupSlot {
    player: string;
    position: FieldingPosition;
}
export interface LineupState {
    battingOrder: LineupSlot[];
    pitcher?: string;
    dh?: boolean;
}
export type Lineups = {
    home: LineupState;
    away: LineupState;
};
export interface InningLine {
    inning: number;
    away: number | null;
    home: number | null;
}
export interface Linescore {
    innings: InningLine[];
    awayTotal: number;
    homeTotal: number;
    hasData: boolean;
}
/**
 * The projection served by `GET /games/:id/state`, realtime snapshots and the
 * scorer. It is compatible with the contract `gameState`; the fields after
 * `rules` are additive and exist so one fold can also answer finish, linescore,
 * batter-rotation and ignored-event questions without a second pass.
 */
export interface GameState {
    status: GameStatus;
    inning: number;
    half: HalfInning;
    outs: number;
    count: Count;
    bases: Bases;
    score: Score;
    battingTeam: TeamSide;
    lastSeq: number;
    lineups: Lineups | null;
    batter: string | null;
    pitcher: string | null;
    pitchCounts: Record<string, number>;
    rules: RulesProfile | null;
    /** Unknown event types that were applied-and-skipped (AUD-DOM-11). */
    ignoredEvents: number;
    /** Completed plate appearances per side; the batter pointer uses it. */
    plateAppearances: Record<TeamSide, number>;
    /** Runs scored in the half currently being played. */
    runsThisHalf: number;
    /** Closed half innings, in order. Use `linescore(state)` for the padded view. */
    linescore: Linescore;
}
export declare const initialState: GameState;
/** The batter for a zero-based plate appearance. Uses the lineup length, 9..12. */
export declare function batterAt(lineup: LineupState | null | undefined, plateAppearance: number): string | null;
/** The batter destination derived from the play code when no `from: "B"` entry exists. */
export declare function batterDestination(code: string): "1" | "2" | "3" | "H" | null;
/** True when the play code is a hit. `SAC`, `SF` and `SH` are not hits. */
export declare function isHit(code: string): boolean;
export declare function isSacrifice(code: string): boolean;
/** True when the batter is out on this play, using the same rules as the fold. */
export declare function ballInPlayBatterOut(payload: BallInPlayPayload): boolean;
/** Outs a ball in play adds, including a batter out with no fielder credit. */
export declare function ballInPlayOuts(payload: BallInPlayPayload): number;
/**
 * Folds one event into the projection. Pure: returns a new object and never
 * mutates its input, so a caller can fold any prefix of the log to get the
 * state as of that sequence number.
 *
 * `inning.end` is the single source of truth for the half boundary: its
 * `payload.inning`, `payload.half` and `payload.runsScored` are validated by
 * `validateInningEnd`; the fold itself advances from the state it already has
 * and records the runs it actually counted, so an inconsistent payload cannot
 * make the state and the linescore disagree.
 */
export declare function applyEvent(state: GameState, stored: StoredEvent): GameState;
export interface FoldOptions {
    /**
     * Existing projection of an earlier prefix. `events` must be the suffix that
     * is not already included in `from`: the resolver cannot un-fold an event in
     * the base projection, so a correction that targets the prefix needs a full
     * fold from `initialState` instead.
     */
    from?: GameState;
}
/**
 * Folds the applied events in ascending `seq`. Skipped events still advance
 * `lastSeq`, so a reconnect cursor never replays them.
 */
export declare function foldGame(events: readonly StoredEvent[], options?: FoldOptions): GameState;
/** Compatibility alias: fold a non-overlapping suffix onto an existing state. */
export declare function foldEvents(events: readonly StoredEvent[], from?: GameState): GameState;
/**
 * One linescore derivation. An event log is folded once; a state reuses the
 * closed halves it already carries. Both paths pad to the regulation distance
 * (nine by default, the configured innings for a custom profile) and never use
 * `inning.end.payload.runsScored` independently of the fold.
 */
export declare function linescore(source: readonly StoredEvent[] | GameState): Linescore;
/** Amount of regular innings completed, derived from closed halves only. */
export declare function closedInnings(state: GameState): {
    full: number;
    last: InningLine | null;
    lastHalf: HalfInning | null;
};
export { appliedEvents, isKnownEvent, isKnownEventType };
