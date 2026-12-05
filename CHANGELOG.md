# Changelog

All notable changes to this package are documented here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the package uses
[Semantic Versioning](https://semver.org/spec/v2.0.0.html). During `0.x`, a
minor release may correct a surface that was specified but never implemented;
such a correction is called out explicitly.

## [0.4.0] - 2026-12-05

The wire contract does not change: events stay `olb.event/1`, tracks stay
`olb.track/1`, and the schemas are untouched. The minor bump is for the new
`@olb/contract/domain` subpath export.

### Added

- `@olb/contract/domain`, a pure-TypeScript baseball domain compiled to
  `dist/domain/` (ESM plus declarations). It has no Node or DOM APIs and no
  runtime dependency beyond the package's own types, so the NestJS API and the
  Next.js scorer can run the same code. Main exports: `appliedEvents`,
  `foldGame`, `boxScore`, `linescore`, `seasonStats`, `standings`, `rulesFor`,
  `finishEligibility`, `finishError`, `validateInningEnd`, `validateGameEnd`,
  and the scorer helpers `countPlateAppearances`, `currentBatter`, `outsAdded`,
  `nextPitchNumber` and `undoTargets`.
- `fixtures/games/`: golden fixtures with two real event logs and edge cases
  (lineups of 9–12, derived batter destinations, home runs, forced runs,
  runner scores, amendment chains, inconsistent payloads, walk-offs, extra
  innings, shortened and mercy results, forfeits, suspension/resume, unknown
  event types). They are run with `npm test` against the compiled domain.
- `typescript` 5.9.3 as a dev dependency, matching both consumers.

### Changed

- The shared domain is the single implementation of the state fold, linescore,
  box score, season stats, standings, rules and finish rules. The API and web
  local copies are now adoption debt, not independent references.
- The domain preserves the API `GameState` field set and adds the additive
  fields `plateAppearances`, `runsThisHalf`, `ignoredEvents` and `linescore`.
- `boxScore` is explicitly unofficial: earned runs, fielding averages and W/L/S
  decisions remain out of scope; team errors are a play-by-play total, not a
  fielding line. Players are keyed by id and never dropped for a missing
  roster name (AUD-DOM-09, AUD-DOM-10).

### Fixed

- Batting rotation advances after every completed plate appearance and uses
  the lineup length (9–12) instead of a fixed modulo nine
  (AUD-DOM-01, AUD-CON-09).
- A batter missing from `runnersAdvanced` is placed from the outcome code
  (AUD-CON-04).
- `inning.end` is validated against the projection's inning, half and counted
  runs; the fold records the counted runs (AUD-DOM-02).
- `game.end` derives the score from plays for every reason except `forfeit`,
  which carries the official score; mismatches are rejected (AUD-DOM-03).
- `game.resume` is accepted only from `suspended` (AUD-CON-08).
- Revision and amendment resolution restores a target when its revision is
  later voided, handles chains and never lets a later event hide an earlier
  one (AUD-DOM-08).
- Finish eligibility respects regulation, walk-off, extra innings, shortened,
  mercy and configured innings instead of hardcoded nine/five (AUD-DOM-04).
- Season stats aggregate the box lines, so automatic home runs, forced runs,
  `runner` scores and intentional walks at any count are credited
  (AUD-DOM-05).
- One linescore derivation serves state, box score and viewer (AUD-DOM-07).
- Unknown event types are counted in `ignoredEvents` instead of disappearing
  silently (AUD-DOM-11).

### Notes

- Python gets no domain port. Its package remains the schema and validation
  surface; a second projection implementation would recreate the divergence
  this release removes.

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

[0.4.0]: https://github.com/beny0102/olb-contract/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/beny0102/olb-contract/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/beny0102/olb-contract/releases/tag/v0.2.0
