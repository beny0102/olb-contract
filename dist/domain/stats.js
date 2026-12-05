import { boxScore } from "./boxscore.js";
const cleanBatting = (team, playerId) => ({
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
const cleanPitching = (team, playerId) => ({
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
function addBatting(target, line) {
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
function addPitching(target, line) {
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
export function seasonStatsFromBoxes(games) {
    const batting = new Map();
    const pitching = new Map();
    const key = (team, playerId) => `${team}\u0000${playerId}`;
    for (const game of games) {
        const sides = [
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
                if (!line.playerId)
                    continue;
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
    const pitchingRows = [...pitching.values()].sort((a, b) => a.team.localeCompare(b.team) || a.playerId.localeCompare(b.playerId));
    return { games: games.length, batting: battingRows, pitching: pitchingRows };
}
/** Builds every box score once, then aggregates. */
export function seasonStats(games) {
    return seasonStatsFromBoxes(games.map((game) => ({
        homeTeam: game.homeTeam,
        awayTeam: game.awayTeam,
        box: boxScore(game.events),
    })));
}
