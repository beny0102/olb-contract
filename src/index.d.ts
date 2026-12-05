import type { Event, UnknownEvent } from "../generated/ts/event";
import type { RealtimeMessage } from "../generated/ts/realtime";
import type { Track } from "../generated/ts/track";

export type { Event, UnknownEvent, RealtimeMessage, Track };

/** Every event type this version defines. */
export type KnownEventType = Event["type"];

export interface ValidationResult {
  valid: boolean;
  errors?: string;
}

export declare const CONTRACT_VERSION: "0.3.0";
export declare const SCHEMA_VERSION: "1";
/** Media type of the live game stream (one JSON frame per `data:` line). */
export declare const REALTIME_MEDIA_TYPE: "text/event-stream";

export declare const KNOWN_EVENT_TYPES: readonly KnownEventType[];
export declare function isKnownEventType(type: unknown): type is KnownEventType;

export declare class UnknownEventTypeError extends Error {
  readonly event: UnknownEvent;
  constructor(event: UnknownEvent);
}

export declare function validate(kind: "event" | "track" | "realtime", value: unknown): ValidationResult;

export declare function isEvent(value: unknown): value is Event | UnknownEvent;
/** Validate and narrow to the known union; throws `UnknownEventTypeError` for a new type. */
export declare function parseEvent(value: unknown): Event;
/** Validate any event, including one whose type this version does not know. */
export declare function parseAnyEvent(value: unknown): Event | UnknownEvent;

export declare function isTrack(value: unknown): value is Track;
export declare function parseTrack(value: unknown): Track;

export declare function isRealtimeMessage(value: unknown): value is RealtimeMessage;
export declare function parseRealtimeMessage(value: unknown): RealtimeMessage;

/** Component paths that carry private free text, relative to the event. */
export declare const PRIVATE_FIELDS: Record<KnownEventType, string[]>;

export declare const schemas: {
  event: Record<string, unknown>;
  track: Record<string, unknown>;
  realtime: Record<string, unknown>;
};
