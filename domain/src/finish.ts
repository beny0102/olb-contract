import type { GameState } from "./fold.js";
import { closedInnings } from "./fold.js";
import { regulationInnings, type EffectiveRules } from "./rules.js";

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

function homeLeads(state: GameState): boolean {
  return state.score.home > state.score.away;
}

function tied(state: GameState): boolean {
  return state.score.home === state.score.away;
}

/**
 * How many innings are in the books, measured from the last closed half:
 * a closed top of the fifth is 4.5 innings, a closed bottom is whole innings.
 */
function inningsPlayed(state: GameState): number {
  const { last, lastHalf } = closedInnings(state);
  if (!last) return 0;
  return lastHalf === "top" ? last.inning - 0.5 : last.inning;
}

function lastInning(state: GameState): number {
  return closedInnings(state).last?.inning ?? 0;
}

function completedHalf(state: GameState): "top" | "bottom" | null {
  return closedInnings(state).lastHalf;
}

/**
 * True once a shortened result has enough official innings. A closed top of
 * the fifth with the home team ahead is 4.5 innings, but it is the official
 * shortened game because the home half is unnecessary.
 */
function shortenedMinimumReached(state: GameState, rules: EffectiveRules): boolean {
  const played = inningsPlayed(state);
  const half = completedHalf(state);
  return (
    played >= rules.minimumInnings ||
    (half === "top" && homeLeads(state) && played + 0.5 >= rules.minimumInnings)
  );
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
export function finishEligibility(
  state: GameState,
  rules: EffectiveRules,
): FinishEligibility {
  const regulation = regulationInnings(rules);
  const last = lastInning(state);
  const half = completedHalf(state);
  const winner = !tied(state);
  const reasons: string[] = [];

  const regulationReached = last >= regulation;
  const canComplete =
    state.status !== "final" &&
    state.status !== "forfeit" &&
    regulationReached &&
    winner &&
    (half === "bottom" || (half === "top" && homeLeads(state)));

  if (!canComplete) {
    if (!regulationReached) {
      reasons.push(`Regulation is not complete (${last}/${regulation} innings).`);
    } else if (!winner) {
      reasons.push(
        rules.allowTies
          ? "The game is tied; the rules allow a tied final."
          : "The game is tied; extra innings are required.",
      );
    } else if (half === "top" && !homeLeads(state)) {
      reasons.push("The home team must bat before the game can complete.");
    } else {
      reasons.push("The game cannot be completed from its current state.");
    }
  }

  const played = inningsPlayed(state);
  const minimum = rules.minimumInnings;
  const minimumReached = shortenedMinimumReached(state, rules);
  // The mercy rule can end a game before the ordinary minimum when the
  // competition configures an earlier threshold.
  const mercy = mercyReached(state, rules);
  const canShorten =
    state.status !== "final" &&
    state.status !== "forfeit" &&
    half !== null &&
    (minimumReached || mercy) &&
    (winner || rules.allowTies);

  if (!canShorten) {
    if (half === null) {
      reasons.push("No half inning has been completed.");
    } else if (!minimumReached && !mercy) {
      reasons.push(
        `A shortened game needs at least ${minimum} innings; ${played} are official.`,
      );
    } else if (!winner && !rules.allowTies) {
      reasons.push("A shortened game cannot end in a tie unless the rules allow ties.");
    } else {
      reasons.push("The game cannot be shortened from its current state.");
    }
  }

  return { canComplete, canShorten, reasons };
}

/**
 * The reason string the API returns when an operator tries to end a game. A
 * `null` means the requested ending is legal.
 */
export function finishError(
  state: GameState,
  reason: FinishReason,
  rules: EffectiveRules,
): string | null {
  const eligibility = finishEligibility(state, rules);
  if (reason === "completed" && eligibility.canComplete) return null;
  if (reason === "shortened" && eligibility.canShorten) return null;

  const regulation = regulationInnings(rules);
  const last = lastInning(state);
  const half = completedHalf(state);

  if (reason === "completed") {
    if (last < regulation) {
      return `A completed game needs ${regulation} innings; only ${last} are complete.`;
    }
    if (tied(state)) {
      return rules.allowTies
        ? "The game is tied; the rules allow a tied final, so record it as shortened."
        : "The game is tied; extra innings are required before completion.";
    }
    if (half === "top" && !homeLeads(state)) {
      return "The home team must bat before the game can be completed.";
    }
    return "The game cannot be completed from its current state.";
  }

  if (half === null) {
    return "A shortened game needs at least one completed half inning.";
  }
  if (!shortenedMinimumReached(state, rules) && !mercyReached(state, rules)) {
    return `A shortened game needs at least ${rules.minimumInnings} innings; ${inningsPlayed(state)} are official.`;
  }
  if (tied(state) && !rules.allowTies) {
    return "A shortened game cannot end in a tie unless the rules allow ties.";
  }
  return "The game cannot be shortened from its current state.";
}

/** The best available ending, for a scorer button or a status badge. */
export function finishMode(state: GameState, rules: EffectiveRules): FinishMode {
  const eligibility = finishEligibility(state, rules);
  if (eligibility.canComplete) return "completed";
  if (eligibility.canShorten) return "shortened";
  return "blocked";
}

/** True once the mercy threshold and inning have both been reached. */
export function mercyReached(state: GameState, rules: EffectiveRules): boolean {
  if (!rules.mercy) return false;
  const { last, lastHalf } = closedInnings(state);
  if (!last) return false;
  const completed = lastHalf === "bottom" ? last.inning : last.inning - 1;
  return (
    completed >= rules.mercyAfterInning &&
    Math.abs(state.score.home - state.score.away) >= rules.mercyRuns
  );
}

/** True after the last regulation inning has been closed (bottom or top). */
export function regulationComplete(state: GameState, rules: EffectiveRules): boolean {
  return lastInning(state) >= regulationInnings(rules);
}

/** The automatic extra-inning runner is eligible after regulation. */
export function placedRunnerEligible(state: GameState, rules: EffectiveRules): boolean {
  return (
    rules.extraInnings &&
    rules.extraInningsPlacedRunner &&
    state.inning > regulationInnings(rules) &&
    state.half === "top"
  );
}

/** Current pitch count for a pitcher, from the additive state map. */
export function pitchCount(state: GameState, playerId: string): number {
  return state.pitchCounts[playerId] ?? 0;
}
