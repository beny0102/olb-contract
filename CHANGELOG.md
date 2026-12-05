# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). During `0.x`, a
minor release may correct a surface that was specified but never implemented;
such a correction is called out explicitly.

## [0.3.0] - 2026-12-05

The wire media types do not change: events stay `olb.event/1`, tracks stay
`olb.track/1`. Every event-schema addition is optional, so a 0.2.0 producer
still validates.

### Added

- Unknown event types are accepted as envelope plus object payload. The known
  TypeScript `Event` remains the 15-branch discriminated union; new exports are
  `UnknownEvent`, `parseAnyEvent`, `isKnownEventType`, `KNOWN_EVENT_TYPES` and
  `UnknownEventTypeError` (with `.event`). Python exports the equivalent
  `UnknownEvent`, `parse_any_event`, `is_known_event_type`,
  `KNOWN_EVENT_TYPES` and `UnknownEventTypeError`.
- `amendment.payload.targetId`: the UUIDv7 of the amended event. When present
  it is authoritative and `targetSeq` is a compatibility cursor. An offline
  producer may send a `targetSeq` that differs from the authoritative log; the
  API resolves by `targetId`, rewrites `targetSeq` to the target's actual `seq`
  before storing, and does not reject the mismatch. Folds void by `targetId`
  when present, otherwise by `targetSeq`. README defines the cross-game and
  ordering rules consumers must enforce.
- `game.start.payload.home` and `away` team descriptors (`name`, optional
  `teamSeasonId`).
- `x-olb-private` annotations on free-text schema properties, and generated
  `PRIVATE_FIELDS` in TypeScript and Python with paths relative to the event
  (`actor.id`, `payload.text`, `payload.umpires[].name`, ...).
- `track.fit.algorithm` as the preferred name for the fitting algorithm.
- `REALTIME_MEDIA_TYPE` (`text/event-stream`) in TypeScript.
- Conformance fixtures for `game.start`, `lineup.set`, `discrepancy`,
  `amendment` with `targetId`, `note`, an unknown event type, the three SSE
  frames, and the new track constraints.

### Changed

- The realtime schema now describes the Server-Sent Events the API actually
  emits: `snapshot`, `state` and `heartbeat`, each with `gameId`, `seq` and
  `lastSeq`; state-bearing frames carry the contract `gameState`. The
  never-implemented WebSocket `subscribe`, `ping`, `event` and `bye` messages
  are removed. This is a correction within `0.x`; no consumer implemented the
  old messages.
- `ball_in_play` batter destination, out accounting, pitch count base, and
  game lifecycle are now normative in the README. When `runnersAdvanced` omits
  the batter, the code prefix derives the destination; live `gameState.outs`
  stays 0..2 and only `inning.end` advances the half; `pitch.count` is the
  pre-pitch count and is informative; `game.resume` is valid only from
  `suspended`.
- A `resolved` discrepancy now requires `resolution`.
- `track.samples[].t` has a minimum of 0 and must be strictly increasing.
  `quality` remains required for `source: vision` and is optional for `sim` and
  `import`.
- `track.kind` documents that only `pitch` is in scope for v1; the other values
  are reserved and must not be produced.
- The TS `parseRealtimeMessage` error names the `text/event-stream` media type.

### Deprecated

- `amendment.payload.replacement`: only `null` is accepted. Append a corrected
  event with envelope `revisionOf` instead. Removal is planned for a later
  major.
- `track.fit.model`: use `fit.algorithm`. Both are accepted; `algorithm` wins.

### Fixed

- Fixtures `event-game-end-shortened.json` and `event-placed-runner.json` shared
  an id and a seq; they are now unique.
- `event-ball-in-play.json` credited a putout on a double.
- The contract audit reported `note.text` as unbounded; it already had
  `minLength: 1` and `maxLength: 4000`, so no change was needed.

## [0.2.0] - 2026-11-12

### Added

- Pitch calls `H` (hit by pitch) and `I` (intentional ball).
- Substitution reasons `courtesy` and `reentry`, with the `reentry` marker.
- `lineup.set.payload.dh`.
- Placed extra-inning runners: `runner.from: "bench"` with `kind: "placed"`.
- Optional `game.start.payload.rules` (`RulesProfile`).
- Optional `gameState.lineups`, `batter`, `pitcher`, `pitchCounts` and `rules`.
- `game.end` reason `shortened`, for a final game ended before the regulation
  distance (rain, darkness, mercy, curfew).

The event media type stayed `olb.event/1`; all additions were optional.

[0.3.0]: https://github.com/beny0102/olb-contract/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/beny0102/olb-contract/releases/tag/v0.2.0
