import type { GameState } from "./fold.js";
export interface StandingsGame {
    homeTeam: string;
    awayTeam: string;
    state: GameState;
}
export interface StandingsTeam {
    team: string;
    w: number;
    l: number;
    runsFor: number;
    runsAgainst: number;
    pct: number;
}
export interface Standings {
    games: number;
    teams: StandingsTeam[];
}
/**
 * Standings derived from finished games only. A forfeit is terminal like a
 * completed or shortened game; its official score (derived by the fold from
 * `finalScore`) decides the winner. A tied game counts its runs but no W/L.
 * Labels are compared exactly: there is no team registry yet.
 */
export declare function computeStandings(games: readonly StandingsGame[]): Standings;
/** Alias with the shorter name used by the domain API. */
export declare const standings: typeof computeStandings;
