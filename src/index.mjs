import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import eventSchema from "../dist/schema/event.schema.json" with { type: "json" };
import realtimeSchema from "../dist/schema/realtime.schema.json" with { type: "json" };
import trackSchema from "../dist/schema/track.schema.json" with { type: "json" };

/** Version of the package. Mirrors package.json; a test keeps the two in sync. */
export const CONTRACT_VERSION = "0.3.0";
/** Version of the wire schema family. Part of every media type. */
export const SCHEMA_VERSION = "1";
/** Media type of the live game stream (one JSON frame per `data:` line). */
export const REALTIME_MEDIA_TYPE = "text/event-stream";

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
// An annotation, not a validation keyword. Registered so that strict mode
// accepts it in the schemas this package ships.
ajv.addKeyword({ keyword: "x-olb-private", schemaType: "boolean" });

const validators = {
  event: ajv.compile(eventSchema),
  track: ajv.compile(trackSchema),
  realtime: ajv.compile(realtimeSchema),
};

function describe(errors) {
  return errors
    .map((error) => `${error.instancePath || "/"} ${error.message}`)
    .join("; ");
}

function validate(kind, value) {
  const valid = validators[kind](value);
  return valid ? { valid: true } : { valid: false, errors: describe(validators[kind].errors) };
}

function knownTypeOf(branch) {
  return branch?.allOf
    ?.map((part) => part?.properties?.type?.const)
    .find((type) => typeof type === "string");
}

/**
 * Event types this version understands, in schema order.
 *
 * An event of any other type is still a valid log entry (see `parseAnyEvent`),
 * but its payload is opaque and it must not change folded state.
 */
export const KNOWN_EVENT_TYPES = Object.freeze(
  eventSchema.oneOf.map(knownTypeOf).filter((type) => typeof type === "string"),
);

/** True when `type` is one of the event types this version defines. */
export function isKnownEventType(type) {
  return KNOWN_EVENT_TYPES.includes(type);
}

/**
 * Thrown by `parseEvent` for a well-formed event whose type was added by a
 * later minor version. The event is available as `.event`.
 */
export class UnknownEventTypeError extends Error {
  constructor(event) {
    super(
      `unknown olb.event/1 type "${event.type}"; this version defines ${KNOWN_EVENT_TYPES.length} types. ` +
        "Use parseAnyEvent() to read events added by a later minor version.",
    );
    this.name = "UnknownEventTypeError";
    this.event = event;
  }
}

/** True when the value is a structurally valid event, known type or not. */
export function isEvent(value) {
  return validators.event(value);
}

/**
 * Validate an event and narrow it to the known union. Throws
 * `UnknownEventTypeError` when the envelope is valid but the type is unknown,
 * so callers cannot silently fold an opaque payload.
 */
export function parseEvent(value) {
  if (!validators.event(value)) {
    throw new Error(`invalid olb.event/1: ${describe(validators.event.errors)}`);
  }
  if (!isKnownEventType(value.type)) {
    throw new UnknownEventTypeError(value);
  }
  return value;
}

/**
 * Validate an event of any type. Known types come back in the discriminated
 * union; an unknown type comes back as an opaque `UnknownEvent`.
 */
export function parseAnyEvent(value) {
  if (!validators.event(value)) {
    throw new Error(`invalid olb.event/1: ${describe(validators.event.errors)}`);
  }
  return value;
}

export function isTrack(value) {
  return validators.track(value);
}

export function parseTrack(value) {
  if (!validators.track(value)) {
    throw new Error(`invalid olb.track/1: ${describe(validators.track.errors)}`);
  }
  return value;
}

export function isRealtimeMessage(value) {
  return validators.realtime(value);
}

export function parseRealtimeMessage(value) {
  if (!validators.realtime(value)) {
    throw new Error(
      `invalid ${REALTIME_MEDIA_TYPE} frame: ${describe(validators.realtime.errors)}`,
    );
  }
  return value;
}

/**
 * Free-text paths that must be redacted before an event leaves the league's
 * trust boundary, keyed by event type and relative to the event itself.
 *
 * Derived from `x-olb-private` annotations in the bundled event schema. The
 * envelope paths (`actor.id`) appear under every type because every event
 * carries them.
 */
function collectPrivateFields() {
  const defs = eventSchema.$defs;
  const resolve = (ref) =>
    typeof ref === "string" && ref.startsWith("#/$defs/") ? defs[ref.slice("#/$defs/".length)] : undefined;

  function walk(node, prefix, found, depth) {
    if (!node || typeof node !== "object" || depth > 30) return;
    if (node.$ref) walk(resolve(node.$ref), prefix, found, depth + 1);
    if (node["x-olb-private"] === true && prefix) {
      found.add(prefix);
      return;
    }
    for (const part of node.allOf ?? []) walk(part, prefix, found, depth + 1);
    for (const [key, child] of Object.entries(node.properties ?? {})) {
      walk(child, prefix ? `${prefix}.${key}` : key, found, depth + 1);
    }
    if (node.items) walk(node.items, `${prefix}[]`, found, depth + 1);
  }

  const fields = {};
  for (const branch of eventSchema.oneOf) {
    const type = knownTypeOf(branch);
    if (!type) continue;
    const found = new Set();
    walk(branch.allOf?.[0], "", found, 0); // envelope
    for (const part of branch.allOf ?? []) {
      if (part?.properties?.payload) walk(part.properties.payload, "payload", found, 0);
    }
    fields[type] = [...found].sort();
  }
  return fields;
}

export const PRIVATE_FIELDS = collectPrivateFields();

export { validate };
export const schemas = {
  event: eventSchema,
  track: trackSchema,
  realtime: realtimeSchema,
};
