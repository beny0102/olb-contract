import type { Event } from "@olb/contract/types";
import { type FinishReason } from "./finish.js";
import type { GameState } from "./fold.js";
import type { EffectiveRules } from "./rules.js";
export type ValidationResult = {
    ok: true;
    errors: [];
} | {
    ok: false;
    errors: string[];
};
export declare const valid: () => ValidationResult;
export declare const invalid: (...errors: string[]) => ValidationResult;
/**
 * Checks an `inning.end` against the projection. The state is the source of
 * truth for the inning, the half and the runs; the payload must agree, and the
 * payload outs may not claim fewer outs than the fold already recorded.
 */
export declare function validateInningEnd(state: GameState, event: Event & {
    type: "inning.end";
}): ValidationResult;
/**
 * Checks a `game.end` payload. For every reason except `forfeit` the score is
 * derived from the plays, so `finalScore` must match it; a forfeit carries the
 * official awarded score and is allowed to differ.
 */
export declare function validateGameEnd(state: GameState, event: Event & {
    type: "game.end";
}): ValidationResult;
/** Checks a requested finish reason against the rules profile. */
export declare function validateFinish(state: GameState, reason: FinishReason, rules: EffectiveRules): ValidationResult;
/**
 * Dispatch used by a writer before appending: unknown and audit events need no
 * projection check, while the two events that assert a result are validated.
 */
export declare function validateEvent(state: GameState, event: Event): ValidationResult;
