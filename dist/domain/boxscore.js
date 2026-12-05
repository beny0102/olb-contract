import { appliedEvents, isKnownEvent } from "./events.js";
import { applyEvent, ballInPlayOuts, foldGame, initialState, isHit, isSacrifice, linescore, } from "./fold.js";
const cleanBatting = (playerId) => ({
    playerId,
    position: null,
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
const cleanPitching = (playerId) => ({
    playerId,
    pitches: 0,
    outs: 0,
    battersFaced: 0,
    h: 0,
    r: 0,
    bb: 0,
    so: 0,
    hbp: 0,
});
function sideBox() {
    return { batting: new Map(), pitching: new Map() };
}
function batter(side, playerId) {
    let line = side.batting.get(playerId);
    if (!line) {
        line = cleanBatting(playerId);
        side.batting.set(playerId, line);
    }
    return line;
}
function pitcher(side, playerId) {
    let line = side.pitching.get(playerId);
    if (!line) {
        line = cleanPitching(playerId);
        side.pitching.set(playerId, line);
    }
    return line;
}
function fieldingSide(state) {
    return state.battingTeam === "home" ? "away" : "home";
}
function onMound(state) {
    return state.pitcher ?? state.lineups?.[fieldingSide(state)]?.pitcher ?? null;
}
function isBallCall(call) {
    return call === "B" || call === "P" || call === "I";
}
function playRuns(payload) {
    const advances = payload.runnersAdvanced ?? [];
    const explicitBatter = advances.some((advance) => advance.from === "B");
    const explicitRuns = advances.filter((advance) => advance.to === "H").length;
    const batterHomeRun = !explicitBatter && /^HR/i.test(payload.code);
    return {
        runs: explicitRuns + (batterHomeRun ? 1 : 0),
        batterHomeRun,
        explicitBatter,
    };
}
/**
 * Builds the box score from the same applied log and the same fold that
 * produce the state, so the two cannot disagree. Runs credited to a player
 * come from every scoring path: automatic home runs, forced runs on walks and
 * hit-by-pitches, `runner` events, and explicit advances. A pitcher appears as
 * soon as he faces a batter, even if no `pitch` event was recorded.
 */
export function boxScore(events, options = {}) {
    const applied = appliedEvents(events);
    const finalState = options.state ?? foldGame(events);
    const sides = { home: sideBox(), away: sideBox() };
    const errors = { home: 0, away: 0 };
    let state = initialState;
    let gameId = null;
    const scorePlayer = (side, playerId, runs = 1) => {
        batter(sides[side], playerId).r += runs;
    };
    const scorePitcher = (before, runs) => {
        if (runs === 0)
            return;
        const onField = fieldingSide(before);
        const playerId = onMound(before);
        if (playerId)
            pitcher(sides[onField], playerId).r += runs;
    };
    const armFor = (before) => {
        const playerId = onMound(before);
        return playerId ? pitcher(sides[fieldingSide(before)], playerId) : null;
    };
    for (const event of applied) {
        if (!isKnownEvent(event)) {
            state = applyEvent(state, event);
            continue;
        }
        const before = state;
        const side = before.battingTeam;
        const field = fieldingSide(before);
        if (event.type === "game.start") {
            gameId = event.gameId;
        }
        if (event.type === "pitch") {
            const payload = event.payload;
            const arm = pitcher(sides[field], payload.pitcher);
            arm.pitches += 1;
            if (payload.call === "H") {
                const line = batter(sides[side], payload.batter);
                line.pa += 1;
                line.hbp += 1;
                arm.hbp += 1;
                arm.battersFaced += 1;
                if (before.bases.third !== null && before.bases.first !== null && before.bases.second !== null) {
                    line.rbi += 1;
                    scorePlayer(side, before.bases.third);
                    scorePitcher(before, 1);
                }
            }
            else if (isBallCall(payload.call)) {
                if (before.count.balls === 3) {
                    const line = batter(sides[side], payload.batter);
                    line.pa += 1;
                    line.bb += 1;
                    arm.bb += 1;
                    arm.battersFaced += 1;
                    if (before.bases.third !== null && before.bases.first !== null && before.bases.second !== null) {
                        line.rbi += 1;
                        scorePlayer(side, before.bases.third);
                        scorePitcher(before, 1);
                    }
                }
            }
            else if ((payload.call === "C" || payload.call === "S" || payload.call === "Q") &&
                before.count.strikes === 2) {
                const line = batter(sides[side], payload.batter);
                line.pa += 1;
                line.ab += 1;
                line.so += 1;
                arm.so += 1;
                arm.battersFaced += 1;
                arm.outs += 1;
            }
            else if (payload.call === "T" && before.count.strikes === 2) {
                const line = batter(sides[side], payload.batter);
                line.pa += 1;
                line.ab += 1;
                line.so += 1;
                arm.so += 1;
                arm.battersFaced += 1;
                arm.outs += 1;
            }
        }
        if (event.type === "ball_in_play") {
            const payload = event.payload;
            const line = batter(sides[side], payload.batter);
            const arm = armFor(before);
            const { runs, batterHomeRun } = playRuns(payload);
            line.pa += 1;
            if (!isSacrifice(payload.code))
                line.ab += 1;
            if (isHit(payload.code)) {
                line.h += 1;
                if (/^2B/i.test(payload.code) || /^D\d/.test(payload.code))
                    line.doubles += 1;
                else if (/^3B/i.test(payload.code) || /^T\d/.test(payload.code))
                    line.triples += 1;
                else if (/^HR/i.test(payload.code))
                    line.hr += 1;
                if (arm)
                    arm.h += 1;
            }
            if (runs > 0) {
                line.rbi += runs;
                scorePitcher(before, runs);
            }
            if (batterHomeRun)
                scorePlayer(side, payload.batter);
            for (const advance of payload.runnersAdvanced ?? []) {
                if (advance.to === "H")
                    scorePlayer(side, advance.player);
            }
            if (arm) {
                arm.battersFaced += 1;
                arm.outs += ballInPlayOuts(payload);
            }
            errors[field] += (payload.fielders ?? []).filter((fielder) => fielder.role === "error").length;
        }
        if (event.type === "runner") {
            const payload = event.payload;
            if (!payload.out && payload.to === "H") {
                scorePlayer(side, payload.player);
                scorePitcher(before, 1);
            }
            if (payload.out) {
                const arm = armFor(before);
                if (arm)
                    arm.outs += 1;
            }
        }
        if (event.type === "interference") {
            const arm = armFor(before);
            if (arm)
                arm.battersFaced += 1;
            const line = batter(sides[side], event.payload.batter);
            line.pa += 1;
            // A bases-loaded interference forces a run; the fold advances the same
            // runners, and the scoring path is covered below from the diff.
            if (before.bases.first !== null && before.bases.second !== null && before.bases.third !== null) {
                line.rbi += 1;
                scorePlayer(side, before.bases.third);
                scorePitcher(before, 1);
            }
        }
        state = applyEvent(state, event);
    }
    const finalLinescore = linescore(finalState);
    const buildSide = (side) => {
        const box = sides[side];
        const lineup = finalState.lineups?.[side]?.battingOrder ?? [];
        const batting = [];
        const seen = new Set();
        for (const slot of lineup) {
            const line = box.batting.get(slot.player) ?? cleanBatting(slot.player);
            line.position = slot.position;
            batting.push(line);
            seen.add(slot.player);
        }
        for (const [playerId, line] of box.batting) {
            if (seen.has(playerId))
                continue;
            batting.push(line);
            seen.add(playerId);
        }
        let hits = 0;
        for (const line of batting) {
            line.avg = line.ab > 0 ? Math.round((line.h / line.ab) * 1000) / 1000 : 0;
            hits += line.h;
        }
        if (batting.length === 0) {
            // An empty lineup is still a valid projection; do not invent players.
        }
        const pitching = [...box.pitching.values()];
        return {
            runs: finalState.score[side],
            hits,
            errors: errors[side],
            linescore: finalLinescore.innings.map((row) => row[side]),
            batting,
            pitching,
        };
    };
    const home = buildSide("home");
    const away = buildSide("away");
    return {
        gameId,
        status: finalState.status,
        home,
        away,
        unofficial: true,
    };
}
/** The event that started the game, if the log has one. */
export function gameIdOf(events) {
    for (const event of appliedEvents(events)) {
        if (isKnownEvent(event) && event.type === "game.start")
            return event.gameId;
    }
    return null;
}
/** A tiny helper for consumers that only need one team's line. */
export function teamBox(score, side) {
    return score[side];
}
/** Re-exported for callers that want the same hit test as the box score. */
export { isHit, isSacrifice };
