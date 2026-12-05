import type { Event, UnknownEvent } from "@olb/contract/types";
/**
 * A log entry. An event of a type this build does not know is still stored and
 * read; the fold skips it (see the contract's open-event rule).
 */
export type StoredEvent = Event | UnknownEvent;
/** Every event type the contract defines at 0.4.0. */
export declare const KNOWN_EVENT_TYPES: readonly ["game.start", "game.end", "lineup.set", "substitution", "pitch", "ball_in_play", "runner", "inning.end", "discrepancy", "amendment", "note", "interference", "ejection", "game.suspend", "game.resume"];
export type KnownEventType = (typeof KNOWN_EVENT_TYPES)[number];
/** True when this version defines the event type. */
export declare function isKnownEventType(type: unknown): type is KnownEventType;
/** Narrows a stored entry to the known event union. */
export declare function isKnownEvent(event: StoredEvent): event is Event;
/** Ascending `seq`, stable for equal sequence numbers. Never mutates the input. */
export declare function sortEvents(events: readonly StoredEvent[]): StoredEvent[];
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
export declare function appliedEvents(events: readonly StoredEvent[]): StoredEvent[];
/** Highest `seq` ever appended, including skipped, superseded and voided entries. */
export declare function lastSequence(events: readonly StoredEvent[], floor?: number): number;
