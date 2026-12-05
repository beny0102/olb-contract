import type { Event } from "@olb/contract/types";
import { finishError, type FinishReason } from "./finish.js";
import type { GameState } from "./fold.js";
import type { EffectiveRules } from "./rules.js";

export type ValidationResult =
  | { ok: true; errors: [] }
  | { ok: false; errors: string[] };

export const valid = (): ValidationResult => ({ ok: true, errors: [] });
export const invalid = (...errors: string[]): ValidationResult => ({ ok: false, errors });

/**
 * Checks an `inning.end` against the projection. The state is the source of
 * truth for the inning, the half and the runs; the payload must agree, and the
 * payload outs may not claim fewer outs than the fold already recorded.
 */
export function validateInningEnd(
  state: GameState,
  event: Event & { type: "inning.end" },
): ValidationResult {
  const errors: string[] = [];
  const payload = event.payload;

  if (payload.inning !== state.inning) {
    errors.push(`inning.end says inning ${payload.inning}; the state is in inning ${state.inning}.`);
  }
  if (payload.half !== state.half) {
    errors.push(`inning.end says ${payload.half}; the state is in the ${state.half}.`);
  }
  if (payload.runsScored !== state.runsThisHalf) {
    errors.push(
      `inning.end runsScored says ${payload.runsScored} run(s); the plays in this half scored ${state.runsThisHalf}.`,
    );
  }
  if (!Number.isInteger(payload.outs) || payload.outs < 0 || payload.outs > 3) {
    errors.push("inning.end outs must be an integer from 0 to 3.");
  } else if (payload.outs < state.outs) {
    errors.push(`inning.end says ${payload.outs} out(s); the fold already recorded ${state.outs}.`);
  }

  return errors.length === 0 ? valid() : invalid(...errors);
}

/**
 * Checks a `game.end` payload. For every reason except `forfeit` the score is
 * derived from the plays, so `finalScore` must match it; a forfeit carries the
 * official awarded score and is allowed to differ.
 */
export function validateGameEnd(
  state: GameState,
  event: Event & { type: "game.end" },
): ValidationResult {
  const { reason, finalScore } = event.payload;
  if (reason === "forfeit") return valid();

  const errors: string[] = [];
  if (finalScore.away !== state.score.away) {
    errors.push(
      `game.end finalScore.away is ${finalScore.away}; the plays score ${state.score.away}.`,
    );
  }
  if (finalScore.home !== state.score.home) {
    errors.push(
      `game.end finalScore.home is ${finalScore.home}; the plays score ${state.score.home}.`,
    );
  }
  return errors.length === 0 ? valid() : invalid(...errors);
}

/** Checks a requested finish reason against the rules profile. */
export function validateFinish(
  state: GameState,
  reason: FinishReason,
  rules: EffectiveRules,
): ValidationResult {
  const error = finishError(state, reason, rules);
  return error ? invalid(error) : valid();
}

/**
 * Dispatch used by a writer before appending: unknown and audit events need no
 * projection check, while the two events that assert a result are validated.
 */
export function validateEvent(state: GameState, event: Event): ValidationResult {
  if (event.type === "inning.end") return validateInningEnd(state, event);
  if (event.type === "game.end") return validateGameEnd(state, event);
  if (event.type === "game.resume" && state.status !== "suspended") {
    return invalid(`game.resume is only valid from suspended; the game is ${state.status}.`);
  }
  return valid();
}
