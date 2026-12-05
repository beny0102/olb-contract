import { type BoxScore } from "./boxscore.js";
import type { StoredEvent } from "./events.js";
export interface SeasonGame {
    gameId?: string;
    homeTeam: string;
    awayTeam: string;
    events: readonly StoredEvent[];
}
export interface SeasonBattingLine {
    team: string;
    playerId: string;
    games: number;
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
    /** Batting average, or 0 when there are no at-bats. */
    avg: number;
}
export interface SeasonPitchingLine {
    team: string;
    playerId: string;
    /** Games in which this pitcher faced at least one batter or threw a pitch. */
    games: number;
    pitches: number;
    outs: number;
    battersFaced: number;
    h: number;
    r: number;
    bb: number;
    so: number;
    hbp: number;
}
export interface SeasonStats {
    games: number;
    batting: SeasonBattingLine[];
    pitching: SeasonPitchingLine[];
}
export interface LabelledBox {
    homeTeam: string;
    awayTeam: string;
    box: BoxScore;
}
/**
 * Aggregates per-game box lines. This is deliberately built on `boxScore`, so
 * league totals and the box score cannot disagree: automatic home runs, runs
 * forced by walks/hit-by-pitches, `runner` events and intentional walks are
 * already credited there. Labels (names, jerseys) are the consumer's job.
 */
export declare function seasonStatsFromBoxes(games: readonly LabelledBox[]): SeasonStats;
/** Builds every box score once, then aggregates. */
export declare function seasonStats(games: readonly SeasonGame[]): SeasonStats;
