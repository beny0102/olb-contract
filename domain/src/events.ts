import type { Event, UnknownEvent } from "@olb/contract/types";

/**
 * A log entry. An event of a type this build does not know is still stored and
 * read; the fold skips it (see the contract's open-event rule).
 */
export type StoredEvent = Event | UnknownEvent;

/** Every event type the contract defines at 0.4.0. */
export const KNOWN_EVENT_TYPES = [
  "game.start",
  "game.end",
  "lineup.set",
  "substitution",
  "pitch",
  "ball_in_play",
  "runner",
  "inning.end",
  "discrepancy",
  "amendment",
  "note",
  "interference",
  "ejection",
  "game.suspend",
  "game.resume",
] as const;

export type KnownEventType = (typeof KNOWN_EVENT_TYPES)[number];

const KNOWN: ReadonlySet<string> = new Set(KNOWN_EVENT_TYPES);

/** True when this version defines the event type. */
export function isKnownEventType(type: unknown): type is KnownEventType {
  return typeof type === "string" && KNOWN.has(type);
}

/** Narrows a stored entry to the known event union. */
export function isKnownEvent(event: StoredEvent): event is Event {
  return isKnownEventType(event.type);
}

/** Ascending `seq`, stable for equal sequence numbers. Never mutates the input. */
export function sortEvents(events: readonly StoredEvent[]): StoredEvent[] {
  return [...events].sort((a, b) => a.seq - b.seq);
}

interface LogIndex {
  events: readonly StoredEvent[];
  byId: Map<string, number>;
  bySeq: Map<number, number>;
}

function indexLog(events: readonly StoredEvent[]): LogIndex {
  const byId = new Map<string, number>();
  const bySeq = new Map<number, number>();
  events.forEach((event, index) => {
    if (!byId.has(event.id)) byId.set(event.id, index);
    if (!bySeq.has(event.seq)) bySeq.set(event.seq, index);
  });
  return { events, byId, bySeq };
}

/**
 * Where a void amendment points, or -1 when the target is missing, foreign or
 * not earlier in the log. `targetId` is authoritative when present; a stale
 * `targetSeq` is never used as a fallback for an unknown id.
 */
function voidTarget(
  event: Event & { type: "amendment" },
  index: number,
  log: LogIndex,
): number {
  const { targetId, targetSeq } = event.payload;
  const targetIndex =
    typeof targetId === "string" ? log.byId.get(targetId) : log.bySeq.get(targetSeq);
  if (targetIndex === undefined || targetIndex >= index) return -1;
  const target = log.events[targetIndex]!;
  return target.gameId === event.gameId ? targetIndex : -1;
}

/**
 * The events a projection actually applies.
 *
 * Resolution is event-level and happens newest first, so a correction can be
 * corrected and a void can be undone:
 *
 * - A revision suppresses the event named by `revisionOf` only while the
 *   revision itself is not voided. A revision that is later voided stops
 *   suppressing its target.
 * - A void amendment (`replacement: null`) suppresses its target only while the
 *   amendment itself is neither voided nor superseded by a later revision. A
 *   null replacement that is later replaced stops voiding.
 * - Revision chains are transitive: with A <- B <- C, B suppresses A and C
 *   suppresses B, so only C applies. A voided B does not suppress A.
 * - When several revisions name the same target, the latest non-voided one
 *   wins; earlier branches and their descendants are superseded by it.
 * - A revision of a voided event applies only when it was appended after the
 *   operative void, so a later correction can replace a voided entry without
 *   reviving the branch that the void removed.
 * - Only earlier entries can be suppressed. A forward reference is ignored, so
 *   a later event can never hide an event that already happened.
 * - `targetId` is authoritative; `targetSeq` is used only when `targetId` is
 *   absent. A target in another game or a missing target is ignored by the
 *   fold (the enforcing writer rejects it instead).
 *
 * Unknown event types participate in the envelope rules and remain in the
 * result; the fold skips them. Both the original and the correction stay in
 * the log: the correction only makes the fold skip the original.
 */
export function appliedEvents(events: readonly StoredEvent[]): StoredEvent[] {
  const ordered = sortEvents(events);
  const log = indexLog(ordered);
  const voided = new Set<number>();
  const voidedBy = new Map<number, number>();
  const superseded = new Set<number>();
  /** Target -> the newest non-voided revision that replaced it. */
  const latestRevisionTarget = new Map<number, number>();
  /** Entry -> the revision that superseded it. */
  const supersededBy = new Map<number, number>();

  for (let index = ordered.length - 1; index >= 0; index -= 1) {
    const event = ordered[index]!;

    if (isKnownEvent(event) && event.type === "amendment" && event.payload.replacement === null) {
      const operative = !voided.has(index) && !superseded.has(index);
      if (operative) {
        const target = voidTarget(event, index, log);
        if (target >= 0) {
          voided.add(target);
          if (!voidedBy.has(target)) voidedBy.set(target, index);
        }
      }
    }

    const revisionOf = event.revisionOf;
    if (typeof revisionOf === "string") {
      const target = log.byId.get(revisionOf);
      if (
        target !== undefined &&
        target < index &&
        ordered[target]!.gameId === event.gameId &&
        !voided.has(index)
      ) {
        const winner = latestRevisionTarget.get(target);
        if (winner !== undefined) {
          // A newer revision of the same event wins; this branch is history.
          superseded.add(index);
          supersededBy.set(index, winner);
        } else {
          superseded.add(target);
          supersededBy.set(target, index);
          latestRevisionTarget.set(target, index);
        }
      }
    }
  }

  // A revision of a branch that lost, or that predates the operative void of
  // its target, is stale too. Iterate because stale parents make stale children.
  let changed = true;
  while (changed) {
    changed = false;
    for (let index = 0; index < ordered.length; index += 1) {
      if (voided.has(index) || superseded.has(index)) continue;
      const revisionOf = ordered[index]!.revisionOf;
      if (typeof revisionOf !== "string") continue;
      const target = log.byId.get(revisionOf);
      if (target === undefined) continue;

      const voidIndex = voidedBy.get(target);
      const branchWinner = supersededBy.get(target);
      const staleBranch =
        branchWinner !== undefined && branchWinner !== index && !voided.has(target);
      const staleVoid = voidIndex !== undefined && index < voidIndex;
      if (staleBranch || staleVoid) {
        superseded.add(index);
        const parentWinner = branchWinner ?? voidIndex;
        if (parentWinner !== undefined) supersededBy.set(index, parentWinner);
        changed = true;
      }
    }
  }

  return ordered.filter((_event, index) => !voided.has(index) && !superseded.has(index));
}

/** Highest `seq` ever appended, including skipped, superseded and voided entries. */
export function lastSequence(events: readonly StoredEvent[], floor = 0): number {
  return events.reduce((max, event) => Math.max(max, event.seq), floor);
}
