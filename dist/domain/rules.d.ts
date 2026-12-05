import type { RulesProfile } from "@olb/contract/types";
import { type StoredEvent } from "./events.js";
/**
 * The contract's `RulesProfile` plus the values the contract stores only
 * implicitly. `mercy` stays the schema boolean; the threshold and the inning it
 * starts at are additive fields so a 0.3.0 `game.start` still validates and
 * folds to the 9-inning defaults.
 */
export interface EffectiveRules extends RulesProfile {
    innings: number;
    mercy: boolean;
    inningLimit: number | null;
    dh: boolean;
    courtesyRunner: boolean;
    pitchLimit: number | null;
    extraInningsPlacedRunner: boolean;
    /** Run difference that ends the game early when `mercy` is on. */
    mercyRuns: number;
    /** First completed inning at which the mercy rule can apply. */
    mercyAfterInning: number;
    /** False when the game must end in a tie after regulation. */
    extraInnings: boolean;
    /** Innings needed before a weather-shortened game is official. */
    minimumInnings: number;
    /** True only when the competition explicitly accepts a tied final. */
    allowTies: boolean;
}
/**
 * Defaults follow the web scorer's rules profile: nine innings, no mercy,
 * designated hitter on, no courtesy runner, no pitch limit, extra innings on.
 */
export declare const DEFAULT_RULES: EffectiveRules;
/**
 * Fills a stored profile with defaults. It accepts both the contract shape
 * (`mercy: boolean`, `extraInningsPlacedRunner`) and the web scorer's older
 * shape (`mercy: { enabled, runs, afterInning }`,
 * `extraInnings: { enabled, placedRunner }`), so a local game does not lose a
 * setting on adoption.
 */
export declare function normalizeRules(input: unknown): EffectiveRules;
/**
 * The effective rules of the log: the last applied `game.start` wins because a
 * restart resets the game. A log without `rules` gets the documented defaults.
 */
export declare function rulesFor(events: readonly StoredEvent[]): EffectiveRules;
/** Number of innings in regulation for this profile. */
export declare function regulationInnings(rules: EffectiveRules): number;
