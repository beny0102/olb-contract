# olb-contract

**The wire contract for [Open League Baseball](https://github.com/beny0102/olb).**

The league API, the web viewer and the in-app scorer speak this schema and nothing else. It is the only compatibility surface in the project, which is why it is versioned, tagged and tested on its own.

> Status: `0.4.0`, alpha. The shapes are stable enough to build against; field-level details may still change before `1.0.0`.

## What is in the box

| Schema | Media type | Purpose |
| --- | --- | --- |
| `event` | `olb.event/1` | One entry in a game's append-only event log |
| `track` | `olb.track/1` | Spatial telemetry for one object over one time window |
| `realtime` | `text/event-stream` | Server-sent frames of a live game: `snapshot`, `state`, `heartbeat` |
| `common` | — | Shared value objects: UUIDv7, timestamps, vectors, game state |

### Event types

| Type | Meaning |
| --- | --- |
| `game.start` / `game.end` | Lifecycle, venue, umpires, optional rules profile, final score |
| `game.suspend` / `game.resume` | Temporary interruption and continuation |
| `lineup.set` / `substitution` | Batting order, positions, pitcher, DH, courtesy and re-entry |
| `pitch` | One pitch: call, count, optional telemetry reference (`H` hit by pitch, `I` intentional ball) |
| `ball_in_play` | Batted-ball outcome and fielders involved |
| `runner` | Stolen base, caught stealing, pickoff, advance, or a placed extra-inning runner |
| `interference` | Batter awarded first base by catcher's interference or obstruction |
| `ejection` | Audit record that a person left the game; the fold does not change state |
| `inning.end` | Outs reached, runs scored, side retired |
| `discrepancy` | A machine/human conflict awaiting review (7.2) |
| `amendment` | Post-game correction with a reason |
| `note` | Free-text annotation, never affects state |

A `game.end` with `reason: "shortened"` is a final game that ended before the regulation distance (rain, darkness, mercy, curfew, etc.); its `finalScore` stands.

The game state projection carries the optional `lineups`, `batter`, `pitcher`,
`pitchCounts` and `rules` fields. They are additive: a log without them folds
exactly as it did at `0.1.0`.

### Amendments and corrections

An amendment corrects an earlier event without mutating the log. Producers
SHOULD send `payload.targetId`; when present it is authoritative and
`payload.targetSeq` is only a compatibility cursor. An offline producer that
knows only its local sequence may send a `targetSeq` that differs from the
target's `seq` in the authoritative log. A log-enforcing consumer MUST resolve
the target by `targetId`, SHOULD rewrite `targetSeq` to the target's actual
`seq` before storing, and MUST NOT reject the amendment for the mismatch.
Readers that fold the log void by `targetId` when present, otherwise by
`targetSeq`. An enforcing consumer must also reject an amendment that breaks
any of these rules:

- the target event exists in the **same game** and precedes the amendment in
  `seq` order;
- the target is not itself an amendment — amendments do not amend amendments,
  so a cycle cannot form;
- envelope `revisionOf`, when present, names an event in the **same game** that
  precedes the correction, and a chain of `revisionOf` references never cycles.

`payload.replacement` is deprecated and only accepts `null`; it will be
removed in a later major. To replace an event, append the corrected event with
envelope `revisionOf` set to the event it supersedes. A superseded or voided
event is skipped by the fold, but its `seq` still counts: `lastSeq` is the
highest entry ever appended, not the highest entry applied.

### Private fields

Free text is private by default (ADR 0013). The schema marks every free-text
field with `"x-olb-private": true`, including `actor.id`. `PRIVATE_FIELDS`
exports the resulting paths per event type, relative to the event:
`payload.text`, `payload.tags`, `payload.umpires[].name`, `actor.id`. Use it to
redact an event before it crosses into a public projection; the fold never
reads these fields. Unknown payload fields and `actor.id` become redactable
once a consumer uses this list instead of a hand-maintained one. `x-olb-private`
is an annotation, not a validation keyword: an Ajv instance built outside this
package must register it with `ajv.addKeyword({ keyword: "x-olb-private", schemaType: "boolean" })`
or use the validators exported here.

Three properties are deliberate and worth knowing before you use it:

1. **Events are append-only.** Corrections are new events with `revisionOf` set. Nothing is mutated, ever.
2. **Every measurement carries uncertainty.** A track sample without `sigma` is rejected — a point without an error estimate is not a measurement.
3. **Unknown fields and event types are allowed.** A consumer built against `1.0` accepts payloads from `1.4` that added fields. An event of an unknown type is structurally valid; `parseEvent` refuses to narrow it and throws `UnknownEventTypeError`, while `parseAnyEvent` returns it as an opaque `UnknownEvent`. The fold logs it and skips it.

## Semantics

These rules are normative. The schema validates shape; a consumer that folds
state must also enforce ordering and cross-event rules, because JSON Schema
cannot express them.

### Folding the log

- Apply events in ascending `seq`, starting from an empty initial state.
- An event whose type this version does not know is **skipped**, but kept in
  the log and counted by `lastSeq`.
- An event with `revisionOf` supersedes the event whose `id` it names. A
  superseded event is skipped; a later revision in the chain applies.
- `amendment` is an audit record: it does not change state. When
  `payload.replacement` is `null` it voids the target (legacy producers); new
  corrections use `revisionOf` instead (see *Amendments and corrections*).
- `discrepancy`, `note` and `ejection` are audit-only and never change state.
- `lastSeq` is the maximum `seq` ever appended, including skipped, superseded
  and voided entries. It is not the number of applied events.

### Outs and the end of a half

`gameState.outs` is always **0..2** while the half is live: the third out is
never stored in state. The third out is recorded by the `inning.end` event,
whose `payload.outs` is 1..3 and includes it.

A fold must **not** advance the half on a third out by itself. It increments
live outs up to 2, and only an explicit `inning.end` flips `half`/`inning`,
clears bases and count, resets outs to 0 and switches `battingTeam`. A
scorekeeper that records the third out appends `inning.end` with `outs: 3`
immediately after the play. An `inning.end` with fewer than 3 outs is legal
only for a walk-off, forfeit or suspended half; it still ends the half.

### Batter destination on a ball in play

`ball_in_play.payload.runnersAdvanced` lists every runner whose base changed.
When it contains an entry with `from: "B"`, that entry is **authoritative** for
the batter. When it does not, the batter is out unless the code prefix derives
a base:

| Code prefix | Batter destination |
| --- | --- |
| `1B`, `S` followed by a digit (scatter `S8`) | first |
| `2B`, `D` followed by a digit (scatter `D7/L`) | second |
| `3B`, `T` followed by a digit | third |
| `HR` | home, and the batter scores |
| `E` | first |
| `FC` | first |
| anything else (`6-3/G`, `SAC`, `DP`, `FO`, ...) | batter is out, no base |

The derived destination obeys the same rules as an explicit one: a derived
`HR` adds a run, a derived base occupies that base, and runners forced by the
derived batter advance only when the producer lists them in
`runnersAdvanced`. `runsBattedIn` is informative for display; the fold counts
runs from destinations, not from this field.

### Pitch count

`pitch.payload.count` is the count **before** the pitch is applied, exactly as
the scorekeeper saw it. It is informative. A fold derives balls and strikes
from the `call` sequence (`B`/`P`/`I` ball, `C`/`S`/`Q` strike, `F`/`T` with
two strikes stay at two, `H` hit-by-pitch, `X` in play) and must not read the
payload count. `pitchNo` is a producer sequence number, also informative.

### Lifecycle

| Event | Status after fold | Notes |
| --- | --- | --- |
| `game.start` | `live` | Full reset; optional `home`/`away` descriptors and `rules` |
| `game.suspend` | `suspended` | In-place; half, count, bases and outs are kept |
| `game.resume` | `live` | **Only valid when the current status is `suspended`** |
| `game.end` | `final` or `suspended` | See the reason mapping below |

`game.end` reasons `completed` and `shortened` are final results (`shortened`
is a regulation-shortened but complete game). `forfeit` is final.
`suspended`, `rain`, `darkness` and `other` set status `suspended` and are
resumable with `game.resume`; the historical reason spellings `rain` and
`darkness` do **not** mean final. A fold that currently maps every non-final
reason to `suspended` is correct; it must additionally reject `game.resume`
when the current status is not `suspended`.

### Live stream

The API emits Server-Sent Events (`text/event-stream`), one JSON object per
`data:` line:

- `snapshot` — `{ type, gameId, seq, lastSeq, state }`, sent once on connect;
- `state` — the same shape after an append; apply it only when `lastSeq` is
  greater than the cursor already rendered;
- `heartbeat` — `{ type, gameId, seq, lastSeq }`, repeats the cursor.

`seq` and `lastSeq` both carry the folded `state.lastSeq`; `state.lastSeq`
equals the frame's `lastSeq`. A minimal projection may omit `lastSeq`, in which
case `seq` is the cursor. Clients must ignore any frame whose `type` or
fields they do not recognise, without closing the stream or clearing the
board. There are no client-to-server frames: a reconnect is a new request and
the server starts it with a fresh `snapshot`.

## Shared baseball domain

`@olb/contract/domain` is the single pure-TypeScript implementation of the
baseball rules shared by the league API and the web scorer. It has no runtime
dependencies and uses no Node or DOM APIs, so the same code runs in NestJS on
Node ESM and in a Next.js browser bundle. The sources live in `domain/src/`
and are compiled to `dist/domain/` (ESM plus declarations, committed like the
generated contract output).

```ts
import {
  appliedEvents,
  foldGame,
  boxScore,
  linescore,
  rulesFor,
  finishEligibility,
  finishError,
  seasonStats,
  standings,
} from "@olb/contract/domain";
```

- `appliedEvents(events)` returns the applied entries in ascending order after
  resolving `revisionOf` and voiding amendments. Resolution considers later
  entries first: `targetId` is authoritative; `targetSeq` is the fallback.
  A revision that is later voided stops suppressing its target, and a later
  event can never hide an earlier one.
- `foldGame(events, options?)` returns the contract-compatible `GameState`:
  status, inning, half, outs, count, bases, score, batting team, last sequence,
  lineups, batter, pitcher, pitch counts and raw rules. Additive fields are
  `plateAppearances`, `runsThisHalf`, `ignoredEvents` and `linescore`.
  Batters rotate through the full 9–12 player lineup, the batter destination
  comes from `runnersAdvanced` or the outcome code, and `inning.end` records
  the runs the fold counted. Unknown event types are skipped and counted. When
  `options.from` is supplied, pass only the suffix that has not been folded;
  a correction that targets the prefix needs a full fold from the start.
- `boxScore(events, options?)` returns batting and pitching lines keyed by
  player id. It is **unofficial**: earned runs, fielding averages and W/L/S
  decisions are out of scope; team errors are a play-by-play total. Every
  lineup player appears, even without a roster name.
- `linescore(events | state)` is the single derivation used by the viewer,
  the box score and the state. It pads closed innings to regulation.
- `seasonStats(games)` aggregates the same per-game box lines, so league
  totals cannot disagree with a box score.
- `standings(games)` keeps the API result shape: terminal games only, forfeits
  use the official score, ties count runs but no W/L.
- `rulesFor(events)` normalizes `game.start.payload.rules` with the documented
  defaults (nine innings, no mercy, extra innings on, five-inning minimum).
  `finishEligibility`, `finishError` and `validateFinish` enforce regulation,
  walk-off, extra-inning, shortened and mercy rules, including a configured
  seven-inning game.
- `validateInningEnd` and `validateGameEnd` are the writer-side checks: an
  `inning.end` payload must agree with the projection, and a non-forfeit
  `game.end` final score must equal the score derived from the plays.
- Scorer helpers (`countPlateAppearances`, `currentBatter`, `outsAdded`,
  `nextPitchNumber`, `undoTargets`) are pure domain functions for the web
  scorekeeper.

Golden fixtures in `fixtures/games/` exercise two real event logs and the edge
cases: 10–12 player lineups, derived batter destinations, home runs with and
without advances, forced runs, runner scores, amendment chains, inconsistent
payloads, walk-offs, extra innings, shortened and mercy results, forfeits,
suspension/resume and unknown event types.

Python gets no domain port on purpose. The Python package is the schema and
validation surface; the projections are consumed by the TypeScript API and
web app. A second implementation would recreate the divergence this phase
removes, so a future Python consumer should call the API or port these
fixtures with identical semantics.

## Distribution

The package is **not published to npm or PyPI**. Consumers use a local
`file:../olb-contract` dependency and keep a sibling checkout of this repository
at an annotated git tag:

- `olb-api` and `olb-web` both declare `"@olb/contract": "file:../olb-contract"`;
- their CI checks out `beny0102/olb-contract` with `ref: v0.4.0` next to the
  consumer before `npm install`;
- local development uses the same sibling layout.

The current release is `v0.4.0` (schema `olb.event/1`, shared domain at
`@olb/contract/domain`). Publishing to a registry is future work; the import
paths below assume the sibling checkout or its built `dist/`.

## TypeScript

```ts
import { parseEvent, isRealtimeMessage } from "@olb/contract";
import type { Event, PitchEvent } from "@olb/contract/types";

const event: Event = parseEvent(incoming); // throws with a readable path on failure

if (event.type === "pitch") {
  const pitch = event as PitchEvent; // narrowed by the discriminated union
  console.log(pitch.payload.call, pitch.payload.count);
}

if (isRealtimeMessage(message) && message.type === "snapshot") {
  console.log(message.state.inning, message.state.score);
}
```

Types are plain `.d.ts` files, so they work in any TypeScript project without a runtime dependency. The validators use Ajv 2020-12 and run in Node, browsers and Workers.

`parseEvent` narrows to the known union and throws `UnknownEventTypeError`
(with the event on `.event`) when a valid event has a type this version does not
define. Use `parseAnyEvent(incoming)` to read a log written by a newer minor;
it returns `Event | UnknownEvent`, and the opaque branch keeps the payload.

## Python

The Python models are generated from the same schemas and covered by the
conformance suite, but they have **no consumer yet**: `olb-sim` and `olb-vision`
are README-only scaffolds, and the API and web app use the TypeScript package.
The examples below run against `generated/python/` or a locally built wheel, not
a registry install.

```python
from olb_contract import parse_any_event, parse_event, validate

validate(document, "event")          # raises jsonschema.ValidationError
event = parse_event(document)        # returns a known Pydantic model
print(event.type, event.seq)

any_event = parse_any_event(document)  # known or UnknownEvent

from olb_contract.event import PitchEvent

if isinstance(event, PitchEvent):
    print(event.payload.call.value)
```

A locally built wheel ships its own copy of the bundled schemas, so validation
works offline and without the repository.

## Coordinates and units

Non-negotiable, because every downstream bug traces back here:

- **Origin**: rear point (apex) of home plate, ground plane.
- **+x**: toward first base. **+y**: toward center field. **+z**: up.
- **Units**: metres, seconds, m/s internally; mph/km/h only at display time.
- **Handedness**: right-handed.

Statcast data is published in feet with its own convention. Import adapters convert and record the original values; mixed units never enter storage.

## Source of truth and generated code

```
schema/*.schema.json          ← the only files edited by hand
        │
        ├── npm run build
        ▼
dist/schema/*.schema.json     self-contained schemas (external $refs inlined)
generated/ts/*.d.ts           TypeScript types
generated/python/**/*.py      Pydantic models
dist/domain/**                shared baseball domain (ESM + declarations)
```

Generated output is **committed**. CI rebuilds it and fails on any diff, so the
generated types cannot drift from the schemas. See
[ADR 0002](https://github.com/beny0102/olb/blob/main/docs/adr/0002-repository-topology.md)
for why this repository exists separately.

### Building

Requires Node 20.10+ and `datamodel-codegen` (installed directly, or available through `uv`).

```bash
npm install
npm run build      # regenerate dist/ and generated/
npm test           # build + conformance suite
npm run check      # build + fail if generated output is stale
```

## Conformance fixtures

`fixtures/` is the compatibility test that every consumer runs:

| Directory | Meaning |
| --- | --- |
| `valid/` | Must be accepted |
| `invalid/` | Must be rejected, for the stated reason |
| `forward/` | Produced by a later minor version; must still be accepted |
| `games/` | Golden event logs with expected state, linescore, box score and finish results |

If your scorer, tracker or viewer passes the same fixtures, it is compatible with the contract — as a test result, not a claim.

## Versioning

- Semantic versioning of the package; the **major version is part of the media type** (`olb.event/1`).
- Within a major: additive only. New optional fields, new event types.
- While the package is `0.x`, a minor release may **correct a surface that was
  specified but never implemented** by any consumer. The correction is called
  out in the CHANGELOG with the replacement. `0.3.0` did this for the realtime
  schema: the unused WebSocket envelope became the SSE frames the API emits.
  This exception ends at `1.0.0`.
- The event media type stays `olb.event/1` across every additive `0.x` release;
  only a new major changes it.
- Deprecation: at least two minor releases of notice and a migration note.
- Breaking changes: new major, written migration path, no silent coercion.
- A consumer that does not recognise an event type logs it and skips it. That behaviour is tested with a "future payload" fixture, not assumed.

## Related repositories

| Repository | Role |
| --- | --- |
| [`olb`](https://github.com/beny0102/olb) | Whitepaper, ADRs, compose profiles, acceptance suite |
| `olb-api` | League API and event log; consumes the TypeScript types, validators and `@olb/contract/domain` |
| `olb-web` | Public viewer, admin console and the in-app scorer at `/score`; consumes the same package |
| `olb-scorer` | Retired standalone scorer (tag `v0.1.0-legacy`), kept only for legacy draft export |
| `olb-vision` | Scaffold, README only; no calibrated pitch tracking yet |
| `olb-sim` | Scaffold, README only; no simulator yet |

## Contributing

Commits need a DCO sign-off: use `git commit -s`; CI checks it.

## License

[Apache-2.0](LICENSE). DCO sign-off, no CLA.
