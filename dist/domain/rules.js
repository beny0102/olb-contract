import { appliedEvents } from "./events.js";
/**
 * Defaults follow the web scorer's rules profile: nine innings, no mercy,
 * designated hitter on, no courtesy runner, no pitch limit, extra innings on.
 */
export const DEFAULT_RULES = Object.freeze({
    innings: 9,
    mercy: false,
    inningLimit: null,
    dh: true,
    courtesyRunner: false,
    pitchLimit: null,
    extraInningsPlacedRunner: false,
    mercyRuns: 10,
    mercyAfterInning: 5,
    extraInnings: true,
    minimumInnings: 5,
    allowTies: false,
});
function asRecord(value) {
    return typeof value === "object" && value !== null && !Array.isArray(value)
        ? value
        : null;
}
function integer(value, fallback, min, max) {
    return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
        ? value
        : fallback;
}
function optionalInteger(value, min, max) {
    return typeof value === "number" && Number.isInteger(value) && value >= min && value <= max
        ? value
        : null;
}
function boolean(value, fallback) {
    return typeof value === "boolean" ? value : fallback;
}
/**
 * Fills a stored profile with defaults. It accepts both the contract shape
 * (`mercy: boolean`, `extraInningsPlacedRunner`) and the web scorer's older
 * shape (`mercy: { enabled, runs, afterInning }`,
 * `extraInnings: { enabled, placedRunner }`), so a local game does not lose a
 * setting on adoption.
 */
export function normalizeRules(input) {
    const raw = asRecord(input);
    if (!raw)
        return { ...DEFAULT_RULES };
    const innings = integer(raw.innings, DEFAULT_RULES.innings, 1, 12);
    const inningLimit = optionalInteger(raw.inningLimit, 1, 12);
    const mercyRaw = raw.mercy;
    const mercyObject = asRecord(mercyRaw);
    const mercy = mercyObject
        ? boolean(mercyObject.enabled, DEFAULT_RULES.mercy)
        : boolean(mercyRaw, DEFAULT_RULES.mercy);
    const mercyRuns = integer(mercyObject?.runs ?? raw.mercyRuns, DEFAULT_RULES.mercyRuns, 1, 30);
    const mercyAfterInning = integer(mercyObject?.afterInning ?? raw.mercyAfterInning, DEFAULT_RULES.mercyAfterInning, 1, 12);
    const extraRaw = raw.extraInnings;
    const extraObject = asRecord(extraRaw);
    const extraInnings = extraObject
        ? boolean(extraObject.enabled, DEFAULT_RULES.extraInnings)
        : boolean(extraRaw, DEFAULT_RULES.extraInnings);
    const extraInningsPlacedRunner = boolean(extraObject?.placedRunner ?? raw.extraInningsPlacedRunner, DEFAULT_RULES.extraInningsPlacedRunner);
    return {
        innings,
        mercy,
        inningLimit,
        dh: boolean(raw.dh, DEFAULT_RULES.dh),
        courtesyRunner: boolean(raw.courtesyRunner, DEFAULT_RULES.courtesyRunner),
        pitchLimit: optionalInteger(raw.pitchLimit, 0, 300),
        extraInningsPlacedRunner,
        mercyRuns,
        mercyAfterInning,
        extraInnings,
        minimumInnings: integer(raw.minimumInnings, Math.min(DEFAULT_RULES.minimumInnings, inningLimit ?? innings), 1, 12),
        allowTies: boolean(raw.allowTies, DEFAULT_RULES.allowTies),
    };
}
/**
 * The effective rules of the log: the last applied `game.start` wins because a
 * restart resets the game. A log without `rules` gets the documented defaults.
 */
export function rulesFor(events) {
    const applied = appliedEvents(events);
    for (let index = applied.length - 1; index >= 0; index -= 1) {
        const event = applied[index];
        if (event && event.type === "game.start") {
            return normalizeRules(event.payload.rules);
        }
    }
    return { ...DEFAULT_RULES };
}
/** Number of innings in regulation for this profile. */
export function regulationInnings(rules) {
    return rules.inningLimit ?? rules.innings;
}
