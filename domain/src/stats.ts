import { boxScore, type BoxScore, type BoxTeam } from "./boxscore.js";
import type { StoredEvent } from "./events.js";
import type { TeamSide } from "./fold.js";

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

const cleanBatting = (team: string, playerId: string): SeasonBattingLine => ({
  team,
  playerId,
  games: 0,
  pa: 0,
  ab: 0,
  r: 0,
  h: 0,
  doubles: 0,
  triples: 0,
  hr: 0,
  rbi: 0,
  bb: 0,
  so: 0,
  hbp: 0,
  avg: 0,
});

const cleanPitching = (team: string, playerId: string): SeasonPitchingLine => ({
  team,
  playerId,
  games: 0,
  pitches: 0,
  outs: 0,
  battersFaced: 0,
  h: 0,
  r: 0,
  bb: 0,
  so: 0,
  hbp: 0,
});

function addBatting(target: SeasonBattingLine, line: BoxTeam["batting"][number]): void {
  target.games += 1;
  target.pa += line.pa;
  target.ab += line.ab;
  target.r += line.r;
  target.h += line.h;
  target.doubles += line.doubles;
  target.triples += line.triples;
  target.hr += line.hr;
  target.rbi += line.rbi;
  target.bb += line.bb;
  target.so += line.so;
  target.hbp += line.hbp;
}

function addPitching(target: SeasonPitchingLine, line: BoxTeam["pitching"][number]): void {
  target.games += 1;
  target.pitches += line.pitches;
  target.outs += line.outs;
  target.battersFaced += line.battersFaced;
  target.h += line.h;
  target.r += line.r;
  target.bb += line.bb;
  target.so += line.so;
  target.hbp += line.hbp;
}

/**
 * Aggregates per-game box lines. This is deliberately built on `boxScore`, so
 * league totals and the box score cannot disagree: automatic home runs, runs
 * forced by walks/hit-by-pitches, `runner` events and intentional walks are
 * already credited there. Labels (names, jerseys) are the consumer's job.
 */
export function seasonStatsFromBoxes(
  games: readonly LabelledBox[],
): SeasonStats {
  const batting = new Map<string, SeasonBattingLine>();
  const pitching = new Map<string, SeasonPitchingLine>();

  const key = (team: string, playerId: string): string => `${team}\u0000${playerId}`;

  for (const game of games) {
    const sides: Array<{ team: string; side: TeamSide }> = [
      { team: game.homeTeam, side: "home" },
      { team: game.awayTeam, side: "away" },
    ];

    for (const { team, side } of sides) {
      const box = game.box[side];
      for (const line of box.batting) {
        const id = key(team, line.playerId);
        let total = batting.get(id);
        if (!total) {
          total = cleanBatting(team, line.playerId);
          batting.set(id, total);
        }
        addBatting(total, line);
      }
      for (const line of box.pitching) {
        if (!line.playerId) continue;
        const id = key(team, line.playerId);
        let total = pitching.get(id);
        if (!total) {
          total = cleanPitching(team, line.playerId);
          pitching.set(id, total);
        }
        addPitching(total, line);
      }
    }
  }

  const battingRows = [...batting.values()]
    .map((line) => ({
      ...line,
      avg: line.ab > 0 ? Math.round((line.h / line.ab) * 1000) / 1000 : 0,
    }))
    .sort((a, b) => a.team.localeCompare(b.team) || a.playerId.localeCompare(b.playerId));

  const pitchingRows = [...pitching.values()].sort(
    (a, b) => a.team.localeCompare(b.team) || a.playerId.localeCompare(b.playerId),
  );

  return { games: games.length, batting: battingRows, pitching: pitchingRows };
}

/** Builds every box score once, then aggregates. */
export function seasonStats(games: readonly SeasonGame[]): SeasonStats {
  return seasonStatsFromBoxes(
    games.map((game) => ({
      homeTeam: game.homeTeam,
      awayTeam: game.awayTeam,
      box: boxScore(game.events),
    })),
  );
}
