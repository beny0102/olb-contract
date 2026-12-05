import { appliedEvents, isKnownEvent, isKnownEventType, lastSequence, } from "./events.js";
import { normalizeRules, regulationInnings } from "./rules.js";
export const initialState = {
    status: "scheduled",
    inning: 1,
    half: "top",
    outs: 0,
    count: { balls: 0, strikes: 0 },
    bases: { first: null, second: null, third: null },
    score: { home: 0, away: 0 },
    battingTeam: "away",
    lastSeq: 0,
    lineups: null,
    batter: null,
    pitcher: null,
    pitchCounts: {},
    rules: null,
    ignoredEvents: 0,
    plateAppearances: { home: 0, away: 0 },
    runsThisHalf: 0,
    linescore: { innings: [], awayTotal: 0, homeTotal: 0, hasData: false },
};
const cleanCount = () => ({ balls: 0, strikes: 0 });
const emptyBases = () => ({ first: null, second: null, third: null });
const emptyLinescore = () => ({
    innings: [],
    awayTotal: 0,
    homeTotal: 0,
    hasData: false,
});
function otherSide(side) {
    return side === "home" ? "away" : "home";
}
function baseKey(base) {
    return base === "1" ? "first" : base === "2" ? "second" : "third";
}
function sideOfHalf(half) {
    return half === "top" ? "away" : "home";
}
function emptyLineup() {
    return { battingOrder: [] };
}
/**
 * Keeps the exposed `lineups` object complete: the contract requires both
 * sides once the field is present, and a side whose lineup has not arrived yet
 * is represented by an empty batting order rather than invented players.
 */
function withLineup(lineups, side, lineup) {
    return {
        home: lineups?.home ?? emptyLineup(),
        away: lineups?.away ?? emptyLineup(),
        [side]: lineup,
    };
}
/** The batter for a zero-based plate appearance. Uses the lineup length, 9..12. */
export function batterAt(lineup, plateAppearance) {
    const order = lineup?.battingOrder ?? [];
    if (order.length === 0)
        return null;
    const index = ((Math.trunc(plateAppearance) % order.length) + order.length) % order.length;
    return order[index]?.player ?? null;
}
function batterFor(state, side, lineups = state.lineups) {
    return batterAt(lineups?.[side], state.plateAppearances[side]);
}
function pitcherFor(lineups, side) {
    return lineups?.[side]?.pitcher ?? null;
}
function cloneRules(rules) {
    return rules ? { ...rules } : null;
}
/**
 * A walk moves only the runners that are forced. The batter always takes
 * first; a runner on third scores only when first and second are occupied.
 */
function forcedAdvance(bases, batter) {
    const next = { ...bases };
    if (next.first === null) {
        next.first = batter;
        return { bases: next, runScored: false };
    }
    if (next.second === null) {
        next.second = next.first;
        next.first = batter;
        return { bases: next, runScored: false };
    }
    if (next.third === null) {
        next.third = next.second;
        next.second = next.first;
        next.first = batter;
        return { bases: next, runScored: false };
    }
    next.third = next.second;
    next.second = next.first;
    next.first = batter;
    return { bases: next, runScored: true };
}
/** The batter destination derived from the play code when no `from: "B"` entry exists. */
export function batterDestination(code) {
    if (/^HR/i.test(code))
        return "H";
    if (/^1B/i.test(code) || /^S\d/.test(code))
        return "1";
    if (/^2B/i.test(code) || /^D\d/.test(code))
        return "2";
    if (/^3B/i.test(code) || /^T\d/.test(code))
        return "3";
    if (/^E/i.test(code) || /^FC/i.test(code))
        return "1";
    return null;
}
/** True when the play code is a hit. `SAC`, `SF` and `SH` are not hits. */
export function isHit(code) {
    return /^(?:HR|[SDT](?![A-Z]))/i.test(code);
}
export function isSacrifice(code) {
    return /^(?:SAC|SF|SH)/i.test(code);
}
function putoutsOf(payload) {
    return (payload.fielders ?? []).filter((fielder) => fielder.role === "putout").length;
}
/** True when the batter is out on this play, using the same rules as the fold. */
export function ballInPlayBatterOut(payload) {
    const explicitBatter = (payload.runnersAdvanced ?? []).find((advance) => advance.from === "B");
    return explicitBatter
        ? explicitBatter.to === "B"
        : batterDestination(payload.code) === null;
}
/** Outs a ball in play adds, including a batter out with no fielder credit. */
export function ballInPlayOuts(payload) {
    return Math.max(putoutsOf(payload), ballInPlayBatterOut(payload) ? 1 : 0);
}
function withInningRun(linescore, inning, half, runs) {
    const innings = linescore.innings.map((row) => ({ ...row }));
    while (innings.length < inning) {
        innings.push({ inning: innings.length + 1, away: null, home: null });
    }
    const row = innings[inning - 1];
    if (half === "top")
        row.away = runs;
    else
        row.home = runs;
    return finalizeLinescore(innings);
}
function finalizeLinescore(innings) {
    let awayTotal = 0;
    let homeTotal = 0;
    for (const row of innings) {
        awayTotal += row.away ?? 0;
        homeTotal += row.home ?? 0;
    }
    return {
        innings,
        awayTotal,
        homeTotal,
        hasData: innings.length > 0,
    };
}
/** Pads a closed-half list to the regulation distance, or to the last extra inning. */
function padLinescore(linescore, rules) {
    if (linescore.innings.length === 0)
        return emptyLinescore();
    const last = linescore.innings[linescore.innings.length - 1].inning;
    const length = Math.max(regulationInnings(rules), last);
    const innings = [];
    for (let inning = 1; inning <= length; inning += 1) {
        innings.push(linescore.innings[inning - 1] ?? { inning, away: null, home: null });
    }
    return finalizeLinescore(innings);
}
function advancePlateAppearance(state, side, lineups = state.lineups) {
    const plateAppearances = {
        home: state.plateAppearances.home,
        away: state.plateAppearances.away,
        [side]: state.plateAppearances[side] + 1,
    };
    return {
        plateAppearances,
        batter: batterAt(lineups?.[side], plateAppearances[side]),
    };
}
function scoreRun(state, side, runs = 1) {
    return {
        score: { ...state.score, [side]: state.score[side] + runs },
        runsThisHalf: state.runsThisHalf + runs,
    };
}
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
export function applyEvent(state, stored) {
    const lastSeq = Math.max(state.lastSeq, stored.seq);
    if (!isKnownEventType(stored.type)) {
        // Kept in the log but never applied; counted so an operator can see it.
        return { ...state, lastSeq, ignoredEvents: state.ignoredEvents + 1 };
    }
    const event = stored;
    const base = { ...state, lastSeq };
    switch (event.type) {
        case "game.start":
            return {
                ...base,
                status: "live",
                inning: 1,
                half: "top",
                outs: 0,
                count: cleanCount(),
                bases: emptyBases(),
                score: { home: 0, away: 0 },
                battingTeam: "away",
                lineups: null,
                batter: null,
                pitcher: null,
                pitchCounts: {},
                rules: cloneRules(event.payload.rules),
                ignoredEvents: 0,
                plateAppearances: { home: 0, away: 0 },
                runsThisHalf: 0,
                linescore: emptyLinescore(),
            };
        case "pitch": {
            const { call, batter, pitcher } = event.payload;
            const side = state.battingTeam;
            const pitchBase = {
                ...base,
                // The event names the pitcher even before a lineup arrives; the state
                // field is a projection, not a roster lookup.
                pitcher: pitcher,
                pitchCounts: {
                    ...state.pitchCounts,
                    [pitcher]: (state.pitchCounts[pitcher] ?? 0) + 1,
                },
            };
            const count = { ...state.count };
            // B, P and I are balls; a fourth one is a walk, not a stored count of 4.
            if (call === "B" || call === "P" || call === "I") {
                count.balls += 1;
                if (count.balls >= 4) {
                    const advance = forcedAdvance(state.bases, batter);
                    return {
                        ...pitchBase,
                        ...advancePlateAppearance(pitchBase, side),
                        count: cleanCount(),
                        bases: advance.bases,
                        ...(advance.runScored
                            ? scoreRun(pitchBase, side)
                            : { score: pitchBase.score, runsThisHalf: pitchBase.runsThisHalf }),
                    };
                }
                return { ...pitchBase, count };
            }
            // H is a hit by pitch: the batter is awarded first base and only the
            // runners it forces advance, exactly as on a walk.
            if (call === "H") {
                const advance = forcedAdvance(state.bases, batter);
                return {
                    ...pitchBase,
                    ...advancePlateAppearance(pitchBase, side),
                    count: cleanCount(),
                    bases: advance.bases,
                    ...(advance.runScored
                        ? scoreRun(pitchBase, side)
                        : { score: pitchBase.score, runsThisHalf: pitchBase.runsThisHalf }),
                };
            }
            // C, S and Q are strikes; a third one is a strikeout.
            if (call === "C" || call === "S" || call === "Q") {
                count.strikes += 1;
                if (count.strikes >= 3) {
                    return {
                        ...pitchBase,
                        ...advancePlateAppearance(pitchBase, side),
                        outs: Math.min(state.outs + 1, 2),
                        count: cleanCount(),
                    };
                }
                return { ...pitchBase, count };
            }
            // A foul never produces a third strike.
            if (call === "F") {
                return {
                    ...pitchBase,
                    count: { balls: count.balls, strikes: Math.min(count.strikes + 1, 2) },
                };
            }
            // A foul tip with two strikes is a strikeout; otherwise it is a strike.
            if (call === "T") {
                if (state.count.strikes >= 2) {
                    return {
                        ...pitchBase,
                        ...advancePlateAppearance(pitchBase, side),
                        outs: Math.min(state.outs + 1, 2),
                        count: cleanCount(),
                    };
                }
                return { ...pitchBase, count: { balls: count.balls, strikes: count.strikes + 1 } };
            }
            // X announces a ball in play; the following `ball_in_play` resets the
            // count, so X itself only advances the sequence number.
            return pitchBase;
        }
        case "ball_in_play": {
            const payload = event.payload;
            const side = state.battingTeam;
            const bases = { ...state.bases };
            const advances = payload.runnersAdvanced ?? [];
            const explicitBatter = advances.find((advance) => advance.from === "B");
            const derived = explicitBatter ? null : batterDestination(payload.code);
            // Clear every base a listed runner leaves before placing anyone, so a
            // chain such as 1 -> 2 and 2 -> 3 does not erase the runner that moved.
            for (const advance of advances) {
                if (advance.from !== "B")
                    bases[baseKey(advance.from)] = null;
            }
            let runs = 0;
            for (const advance of advances) {
                if (advance.to === "H") {
                    runs += 1;
                }
                else if (advance.to !== "B") {
                    bases[baseKey(advance.to)] = advance.player;
                }
            }
            // An explicit `from: "B"` entry is authoritative. With no such entry the
            // code prefix places the batter; a derived home run scores.
            if (!explicitBatter && derived !== null) {
                if (derived === "H")
                    runs += 1;
                else
                    bases[baseKey(derived)] = payload.batter;
            }
            const outs = Math.min(state.outs + ballInPlayOuts(payload), 2);
            return {
                ...base,
                ...advancePlateAppearance(base, side),
                outs,
                count: cleanCount(),
                bases,
                ...(runs > 0
                    ? scoreRun(base, side, runs)
                    : { score: base.score, runsThisHalf: base.runsThisHalf }),
            };
        }
        case "runner": {
            const { player, from, to, kind, out } = event.payload;
            const side = state.battingTeam;
            const bases = { ...state.bases };
            let outs = state.outs;
            // An automatic extra-inning runner is placed directly on a base. There
            // is no runner leaving another base, no pitch and no plate appearance.
            if (kind === "placed") {
                if (to !== "H")
                    bases[baseKey(to)] = player;
                return { ...base, bases };
            }
            if (from !== "bench")
                bases[baseKey(from)] = null;
            if (out) {
                return { ...base, bases, outs: Math.min(outs + 1, 2) };
            }
            if (to === "H") {
                return { ...base, bases, ...scoreRun(base, side) };
            }
            bases[baseKey(to)] = player;
            return { ...base, bases };
        }
        case "inning.end": {
            // The human ends the half. Three outs alone never advance it, and the
            // payload is checked separately so the state and the linescore share one
            // source: the runs the fold counted in this half.
            const linescore = withInningRun(state.linescore, state.inning, state.half, state.runsThisHalf);
            const half = state.half === "top" ? "bottom" : "top";
            const inning = state.half === "bottom" ? state.inning + 1 : state.inning;
            const battingTeam = otherSide(state.battingTeam);
            const next = {
                ...base,
                inning,
                half,
                outs: 0,
                count: cleanCount(),
                bases: emptyBases(),
                battingTeam,
                runsThisHalf: 0,
                linescore,
                batter: null,
                pitcher: pitcherFor(state.lineups, otherSide(battingTeam)),
            };
            return { ...next, batter: batterFor(next, battingTeam) };
        }
        case "game.end": {
            const reason = event.payload.reason;
            const status = reason === "completed" || reason === "shortened"
                ? "final"
                : reason === "forfeit"
                    ? "forfeit"
                    : "suspended";
            // A final game can end mid-half (a walk-off, a called shortened game or
            // a forfeit). Record the runs already scored in that half so the
            // linescore and the play-derived score stay consistent. Suspended games
            // keep the half open for a resume.
            const final = status === "final" || status === "forfeit";
            const linescore = final && state.runsThisHalf > 0
                ? withInningRun(state.linescore, state.inning, state.half, state.runsThisHalf)
                : state.linescore;
            // The score is derived from the plays for every result except a forfeit,
            // where the payload carries the official award. `validateGameEnd` is the
            // gate the API uses to reject a non-forfeit payload that disagrees.
            return {
                ...base,
                status,
                linescore,
                score: reason === "forfeit"
                    ? { ...event.payload.finalScore }
                    : base.score,
            };
        }
        case "lineup.set": {
            const { team, battingOrder, pitcher, dh } = event.payload;
            const lineup = {
                battingOrder: battingOrder.map((slot) => ({
                    player: slot.player,
                    position: slot.position,
                })),
            };
            if (pitcher !== undefined)
                lineup.pitcher = pitcher;
            if (dh !== undefined)
                lineup.dh = dh;
            const lineups = withLineup(state.lineups, team, lineup);
            const next = { ...base, lineups };
            return {
                ...next,
                batter: team === state.battingTeam ? batterFor(next, team) : state.batter,
                pitcher: team === otherSide(state.battingTeam)
                    ? lineup.pitcher ?? state.pitcher
                    : state.pitcher,
            };
        }
        case "substitution": {
            const { team, playerIn, playerOut, position, battingSlot } = event.payload;
            const current = state.lineups?.[team];
            // Without a batting order there is nothing to replace. The event stays
            // in the log for audit, but the fold does not invent a lineup slot.
            if (!current)
                return base;
            const found = current.battingOrder.findIndex((slot) => slot.player === playerOut);
            const index = found >= 0 ? found : battingSlot - 1;
            if (index < 0 || index >= current.battingOrder.length)
                return base;
            const battingOrder = current.battingOrder.map((slot, slotIndex) => slotIndex === index ? { player: playerIn, position } : slot);
            const lineup = { ...current, battingOrder };
            if (position === "1")
                lineup.pitcher = playerIn;
            const lineups = withLineup(state.lineups, team, lineup);
            const currentBatterIndex = team === state.battingTeam && current.battingOrder.length > 0
                ? state.plateAppearances[team] % current.battingOrder.length
                : -1;
            const batter = state.batter === playerOut || index === currentBatterIndex
                ? playerIn
                : state.batter;
            const pitcher = position === "1" && team === otherSide(state.battingTeam)
                ? playerIn
                : state.pitcher === playerOut
                    ? playerIn
                    : state.pitcher;
            return { ...base, lineups, batter, pitcher };
        }
        case "interference": {
            const side = state.battingTeam;
            const advance = forcedAdvance(state.bases, event.payload.batter);
            return {
                ...base,
                ...advancePlateAppearance(base, side),
                count: cleanCount(),
                bases: advance.bases,
                ...(advance.runScored
                    ? scoreRun(base, side)
                    : { score: base.score, runsThisHalf: base.runsThisHalf }),
            };
        }
        case "game.suspend":
            return { ...base, status: "suspended" };
        case "game.resume":
            // AUD-CON-08: only a suspended game may resume. A resume after a final
            // or forfeit is ignored by the fold; the writer rejects it.
            return state.status === "suspended" ? { ...base, status: "live" } : base;
        case "ejection":
        case "discrepancy":
        case "amendment":
        case "note":
            // Audit only: these never change the projection.
            return base;
        default:
            // A newer producer can send a type this build does not know. The
            // `isKnownEventType` guard above already counted it; this keeps the
            // switch exhaustive without trusting the payload.
            return base;
    }
}
/**
 * Folds the applied events in ascending `seq`. Skipped events still advance
 * `lastSeq`, so a reconnect cursor never replays them.
 */
export function foldGame(events, options = {}) {
    const from = options.from ?? initialState;
    const state = appliedEvents(events).reduce(applyEvent, from);
    return {
        ...state,
        lastSeq: lastSequence(events, from.lastSeq),
        linescore: padLinescore(state.linescore, normalizeRules(state.rules)),
    };
}
/** Compatibility alias: fold a non-overlapping suffix onto an existing state. */
export function foldEvents(events, from = initialState) {
    return foldGame(events, { from });
}
/**
 * One linescore derivation. An event log is folded once; a state reuses the
 * closed halves it already carries. Both paths pad to the regulation distance
 * (nine by default, the configured innings for a custom profile) and never use
 * `inning.end.payload.runsScored` independently of the fold.
 */
export function linescore(source) {
    if (Array.isArray(source)) {
        return linescore(foldGame(source));
    }
    const state = source;
    return padLinescore(state.linescore ?? emptyLinescore(), normalizeRules(state.rules));
}
/** Amount of regular innings completed, derived from closed halves only. */
export function closedInnings(state) {
    let full = 0;
    let last = null;
    let lastHalf = null;
    for (const row of state.linescore?.innings ?? []) {
        if (row.home !== null) {
            full = Math.max(full, row.inning);
            last = row;
            lastHalf = "bottom";
        }
        else if (row.away !== null) {
            last = row;
            lastHalf = "top";
        }
    }
    return { full, last, lastHalf };
}
export { appliedEvents, isKnownEvent, isKnownEventType };
