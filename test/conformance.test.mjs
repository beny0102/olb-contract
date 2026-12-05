import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import * as contract from "../src/index.mjs";
import {
  CONTRACT_VERSION,
  KNOWN_EVENT_TYPES,
  PRIVATE_FIELDS,
  REALTIME_MEDIA_TYPE,
  SCHEMA_VERSION,
  UnknownEventTypeError,
  isKnownEventType,
  parseAnyEvent,
  parseEvent,
  parseRealtimeMessage,
  validate,
} from "../src/index.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const readJson = (relative) => JSON.parse(fs.readFileSync(path.join(ROOT, relative), "utf8"));

const ajv = new Ajv2020({ allErrors: true, strict: true });
addFormats(ajv);
ajv.addKeyword({ keyword: "x-olb-private", schemaType: "boolean" });

for (const name of ["event", "track", "realtime"]) {
  ajv.addSchema(readJson(`dist/schema/${name}.schema.json`));
}

const validators = {
  event: ajv.getSchema("urn:olb:v1:event"),
  track: ajv.getSchema("urn:olb:v1:track"),
  realtime: ajv.getSchema("urn:olb:v1:realtime"),
};

const manifest = readJson("fixtures/manifest.json");

for (const { file, schema } of manifest.valid) {
  test(`accepts ${file}`, () => {
    const document = readJson(`fixtures/valid/${file}`);
    const validate = validators[schema];
    assert.ok(validate(document), JSON.stringify(validate.errors, null, 2));
  });
}

for (const { file, schema } of manifest.invalid) {
  test(`rejects ${file}`, () => {
    const document = readJson(`fixtures/invalid/${file}`);
    assert.equal(validators[schema](document), false);
  });
}

// Whitepaper 5.8, rule 4: a consumer from contract 1.0 must accept a payload
// produced by a later minor version that added fields.
for (const { file, schema } of manifest.forward) {
  test(`accepts forward-compatible ${file}`, () => {
    const document = readJson(`fixtures/forward/${file}`);
    const validate = validators[schema];
    assert.ok(validate(document), JSON.stringify(validate.errors, null, 2));
  });
}

test("package and runtime versions agree", () => {
  const pkg = readJson("package.json");
  assert.equal(CONTRACT_VERSION, pkg.version);
  assert.equal(SCHEMA_VERSION, "1");
  assert.match(pkg.version, /^\d+\.\d+\.\d+$/);
});

test("hand-written declarations cover every runtime export", () => {
  const declarations = fs.readFileSync(path.join(ROOT, "src/index.d.ts"), "utf8");
  for (const name of Object.keys(contract)) {
    assert.match(
      declarations,
      new RegExp(`export declare (?:const|function|class) ${name}\\b`),
      `${name} is exported at runtime but missing from src/index.d.ts`,
    );
  }
});

test("event fixtures use unique ids and per-game seqs", () => {
  const events = [...manifest.valid, ...manifest.forward]
    .filter((entry) => entry.schema === "event")
    .map((entry) => readJson(`fixtures/${manifest.valid.includes(entry) ? "valid" : "forward"}/${entry.file}`));
  assert.equal(new Set(events.map((event) => event.id)).size, events.length);
  assert.equal(new Set(events.map((event) => `${event.gameId}:${event.seq}`)).size, events.length);
});

test("rejects an event whose contract version is unknown", () => {
  const document = readJson("fixtures/valid/event-pitch-human.json");
  document.contract = "olb.event/2";
  assert.equal(validators.event(document), false);
});

test("lists the known event types from the schema", () => {
  assert.equal(KNOWN_EVENT_TYPES.length, 15);
  assert.ok(KNOWN_EVENT_TYPES.includes("game.start"));
  assert.ok(KNOWN_EVENT_TYPES.includes("game.resume"));
  assert.equal(isKnownEventType("pitch"), true);
  assert.equal(isKnownEventType("statcast.measurement"), false);
  assert.equal(isKnownEventType(undefined), false);
});

test("a known type parses into the discriminated union", () => {
  const document = readJson("fixtures/valid/event-pitch-human.json");
  assert.equal(parseEvent(document).type, "pitch");
  assert.equal(parseAnyEvent(document).type, "pitch");
});

test("an unknown type is a valid event but parseEvent refuses to narrow it", () => {
  const document = readJson("fixtures/forward/event-unknown-type.json");
  assert.deepEqual(validate("event", document), { valid: true });
  assert.equal(parseAnyEvent(document).type, "statcast.measurement");
  assert.throws(
    () => parseEvent(document),
    (error) =>
      error instanceof UnknownEventTypeError &&
      error.event.type === "statcast.measurement" &&
      error.event.payload.spinRate === 2310,
  );
});

test("parseAnyEvent round-trips the unknown payload unchanged", () => {
  const document = readJson("fixtures/forward/event-unknown-type.json");
  assert.deepEqual(parseAnyEvent(structuredClone(document)), document);
});

test("an invalid event is an error even for an unknown type", () => {
  const document = readJson("fixtures/forward/event-unknown-type.json");
  delete document.actor;
  assert.throws(() => parseAnyEvent(document), /invalid olb\.event\/1/);
  assert.equal(validate("event", document).valid, false);
});

test("an unknown type with an invalid name is rejected", () => {
  const document = readJson("fixtures/forward/event-unknown-type.json");
  document.type = "Statcast Measurement";
  assert.equal(validators.event(document), false);
});

test("the live stream is the SSE snapshot, state and heartbeat frames", () => {
  assert.equal(REALTIME_MEDIA_TYPE, "text/event-stream");
  for (const file of ["realtime-snapshot.json", "realtime-state.json", "realtime-heartbeat.json"]) {
    const frame = readJson(`fixtures/valid/${file}`);
    assert.deepEqual(parseRealtimeMessage(frame), frame);
  }
});

test("a realtime error names the media type", () => {
  const frame = readJson("fixtures/invalid/realtime-unknown-type.json");
  assert.throws(() => parseRealtimeMessage(frame), /text\/event-stream/);
});

test("private fields are derived from schema annotations", () => {
  assert.deepEqual(PRIVATE_FIELDS["note"], ["actor.id", "payload.tags", "payload.text"]);
  assert.deepEqual(PRIVATE_FIELDS["game.start"], ["actor.id", "payload.umpires[].name"]);
  assert.deepEqual(PRIVATE_FIELDS["ball_in_play"], ["actor.id", "payload.description", "payload.raw"]);
  assert.deepEqual(PRIVATE_FIELDS["interference"], ["actor.id", "payload.description"]);
  assert.deepEqual(PRIVATE_FIELDS["amendment"], ["actor.id", "payload.note"]);
  assert.deepEqual(PRIVATE_FIELDS["pitch"], ["actor.id"]);
  assert.deepEqual(Object.keys(PRIVATE_FIELDS).sort(), [...KNOWN_EVENT_TYPES].sort());
});
