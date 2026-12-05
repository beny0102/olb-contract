import type { Event, FieldingPosition } from "@olb/contract/types";
import { type StoredEvent } from "./events.js";
import { isHit, isSacrifice, type GameState, type TeamSide } from "./fold.js";
export interface BoxBattingLine {
    playerId: string;
    position: FieldingPosition | null;
    pa: number;
    ab: number;
    r: number;
    h: number;
    doubles: number;
    triples: number;
    hr: number;
    rbi: number;
    bb: number;
    so: number;
    hbp: number;
    avg: number;
}
export interface BoxPitchingLine {
    playerId: string;
    pitches: number;
    outs: number;
    battersFaced: number;
    h: number;
    r: number;
    bb: number;
    so: number;
    hbp: number;
}
export interface BoxTeam {
    runs: number;
    hits: number;
    errors: number;
    /** One entry per regulation-or-later inning; null means the half was not played. */
    linescore: Array<number | null>;
    batting: BoxBattingLine[];
    pitching: BoxPitchingLine[];
}
/**
 * Batting and pitching lines keyed by player id. An unofficial projection:
 * earned runs, fielding averages and W/L/S decisions are out of scope
 * (AUD-DOM-09). Team errors are a play-by-play total, not a fielding line.
 * Consumers attach names and jersey numbers.
 */
export interface BoxScore {
    gameId: string | null;
    status: GameState["status"];
    home: BoxTeam;
    away: BoxTeam;
    unofficial: true;
}
export interface BoxScoreOptions {
    /** Reuse a state already folded from the same log. */
    state?: GameState;
}
/**
 * Builds the box score from the same applied log and the same fold that
 * produce the state, so the two cannot disagree. Runs credited to a player
 * come from every scoring path: automatic home runs, forced runs on walks and
 * hit-by-pitches, `runner` events, and explicit advances. A pitcher appears as
 * soon as he faces a batter, even if no `pitch` event was recorded.
 */
export declare function boxScore(events: readonly StoredEvent[], options?: BoxScoreOptions): BoxScore;
/** The event that started the game, if the log has one. */
export declare function gameIdOf(events: readonly StoredEvent[]): string | null;
/** A tiny helper for consumers that only need one team's line. */
export declare function teamBox(score: BoxScore, side: TeamSide): BoxTeam;
/** Re-exported for callers that want the same hit test as the box score. */
export { isHit, isSacrifice };
export type { Event };
