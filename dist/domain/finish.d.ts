import type { GameState } from "./fold.js";
import { type EffectiveRules } from "./rules.js";
export type FinishReason = "completed" | "shortened";
export type FinishMode = "completed" | "shortened" | "blocked";
export interface FinishEligibility {
    canComplete: boolean;
    canShorten: boolean;
    /**
     * Human-readable blockers for the paths that are unavailable. Empty only
     * when both `canComplete` and `canShorten` are true.
     */
    reasons: string[];
}
/**
 * A game can be completed when regulation has been reached and a winner
 * exists. If the last closed half is the top of an inning, the home team has
 * already secured the lead, so its half is unnecessary (walk-off logic applies
 * to the bottom). A tie after regulation requires extra innings unless the
 * competition allows ties.
 *
 * The old hardcoded "inning >= 10" rule is gone; a configured seven-inning
 * profile is judged against seven.
 */
export declare function finishEligibility(state: GameState, rules: EffectiveRules): FinishEligibility;
/**
 * The reason string the API returns when an operator tries to end a game. A
 * `null` means the requested ending is legal.
 */
export declare function finishError(state: GameState, reason: FinishReason, rules: EffectiveRules): string | null;
/** The best available ending, for a scorer button or a status badge. */
export declare function finishMode(state: GameState, rules: EffectiveRules): FinishMode;
/** True once the mercy threshold and inning have both been reached. */
export declare function mercyReached(state: GameState, rules: EffectiveRules): boolean;
/** True after the last regulation inning has been closed (bottom or top). */
export declare function regulationComplete(state: GameState, rules: EffectiveRules): boolean;
/** The automatic extra-inning runner is eligible after regulation. */
export declare function placedRunnerEligible(state: GameState, rules: EffectiveRules): boolean;
/** Current pitch count for a pitcher, from the additive state map. */
export declare function pitchCount(state: GameState, playerId: string): number;
