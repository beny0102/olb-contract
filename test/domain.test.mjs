import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_RULES,
  appliedEvents,
  boxScore,
  computeStandings,
  countPlateAppearances,
  finishEligibility,
  finishError,
  foldGame,
  linescore,
  nextPitchNumber,
  outsAdded,
  rulesFor,
  seasonStats,
  undoTargets,
  validateEvent,
  validateGameEnd,
  validateInningEnd,
} from "../dist/domain/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = path.join(ROOT, "fixtures", "games");

const fixture = (name) =>
  JSON.parse(fs.readFileSync(path.join(FIXTURES, `${name}.json`), "utf8"));

const event = (seq, type, payload = {}, extra = {}) => ({
  id: `0192f3d0-0000-7000-8000-${String(800000 + seq).padStart(12, "0")}`,
  seq,
  type,
  actor: { id: "test", kind: "system" },
  gameId: "0192f3d0-0000-7000-8000-000000900000",
  source: "human",
  payload,
  contract: "olb.event/1",
  occurredAt: "2026-11-24T05:00:00.000Z",
  recordedAt: "2026-11-24T05:00:00.000Z",
  ...extra,
});

test("appliedEvents resolves a revision chain to its newest revision", () => {
  const a = event(1, "ball_in_play", { batter: "p", code: "6-3/G", fielders: [], runsBattedIn: 0 });
  const b = event(2, "ball_in_play", { batter: "p", code: "S8", fielders: [], runsBattedIn: 0 }, { revisionOf: a.id });
  const c = event(3, "ball_in_play", { batter: "p", code: "HR/F", fielders: [], runsBattedIn: 0 }, { revisionOf: b.id });
  assert.deepEqual(
    appliedEvents([a, b, c]).map((item) => item.id),
    [c.id],
  );
});

test("a voided revision restores its original and a voided null replacement does not void", () => {
  const a = event(1, "ball_in_play", { batter: "p", code: "6-3/G", fielders: [], runsBattedIn: 0 });
  const b = event(2, "ball_in_play", { batter: "p", code: "HR/F", fielders: [], runsBattedIn: 0 }, { revisionOf: a.id });
  const voidB = event(3, "amendment", { targetSeq: b.seq, targetId: b.id, reason: "data_entry", replacement: null });
  assert.deepEqual(
    appliedEvents([a, b, voidB]).map((item) => item.id),
    [a.id, voidB.id],
  );

  // A null replacement is an amendment, not a revision: a later amendment may
  // void that amendment, which restores the original event.
  const nullVoid = event(2, "amendment", { targetSeq: a.seq, targetId: a.id, reason: "data_entry", replacement: null });
  const unvoid = event(3, "amendment", { targetSeq: nullVoid.seq, targetId: nullVoid.id, reason: "data_entry", replacement: null });
  assert.deepEqual(
    appliedEvents([a, nullVoid, unvoid]).map((item) => item.id),
    [a.id, unvoid.id],
  );
});

test("targetId is authoritative over a stale targetSeq, targetSeq is the fallback", () => {
  const a = event(1, "ball_in_play", { batter: "p", code: "S8", fielders: [], runsBattedIn: 0 });
  const byId = event(2, "amendment", { targetSeq: 99, targetId: a.id, reason: "data_entry", replacement: null });
  assert.deepEqual(appliedEvents([a, byId]).map((item) => item.id), [byId.id]);

  const b = event(3, "ball_in_play", { batter: "q", code: "S8", fielders: [], runsBattedIn: 0 });
  const bySeq = event(4, "amendment", { targetSeq: b.seq, reason: "data_entry", replacement: null });
  assert.deepEqual(appliedEvents([a, byId, b, bySeq]).map((item) => item.id), [byId.id, bySeq.id]);
});

test("a target in another game is never suppressed", () => {
  const otherGame = "0192f3d0-0000-7000-8000-000000900001";
  const a = event(1, "ball_in_play", { batter: "p", code: "S8", fielders: [], runsBattedIn: 0 });
  const foreignVoid = event(
    2,
    "amendment",
    { targetSeq: a.seq, targetId: a.id, reason: "data_entry", replacement: null },
    { gameId: otherGame },
  );
  const foreignRevision = event(
    3,
    "ball_in_play",
    { batter: "p", code: "HR/F", fielders: [], runsBattedIn: 0 },
    { gameId: otherGame, revisionOf: a.id },
  );
  assert.deepEqual(
    appliedEvents([a, foreignVoid, foreignRevision]).map((item) => item.id),
    [a.id, foreignVoid.id, foreignRevision.id],
  );
});

test("a revision branch that lost suppresses its descendants", () => {
  const a = event(1, "ball_in_play", { batter: "p", code: "S8", fielders: [], runsBattedIn: 0 });
  const b = event(2, "ball_in_play", { batter: "p", code: "D8", fielders: [], runsBattedIn: 0 }, { revisionOf: a.id });
  const c = event(3, "ball_in_play", { batter: "p", code: "T8", fielders: [], runsBattedIn: 0 }, { revisionOf: b.id });
  const d = event(4, "ball_in_play", { batter: "p", code: "HR/F", fielders: [], runsBattedIn: 0 }, { revisionOf: a.id });
  assert.deepEqual(appliedEvents([a, b, c, d]).map((item) => item.id), [d.id]);
});

test("unknown events are applied but counted, not folded", () => {
  const f = fixture("unknown-event-ignored");
  const state = foldGame(f.events);
  assert.equal(state.ignoredEvents, 1);
  assert.equal(appliedEvents(f.events).length, f.events.length);
});

test("foldGame folds a non-overlapping suffix onto a prefix", () => {
  const f = fixture("seedfull");
  const cut = 100;
  const prefix = foldGame(f.events.filter((item) => item.seq <= cut));
  const suffix = f.events.filter((item) => item.seq > cut);
  const incremental = foldGame(suffix, { from: prefix });
  assert.deepEqual(incremental, foldGame(f.events));
});

test("a later event cannot hide an earlier one", () => {
  const a = event(1, "ball_in_play", { batter: "p", code: "S8", fielders: [], runsBattedIn: 0 });
  const future = event(3, "ball_in_play", { batter: "q", code: "D8", fielders: [], runsBattedIn: 0 });
  const forward = event(
    2,
    "ball_in_play",
    { batter: "p", code: "HR/F", fielders: [], runsBattedIn: 0 },
    { revisionOf: future.id },
  );
  assert.deepEqual(
    appliedEvents([a, forward, future]).map((item) => item.id),
    [a.id, forward.id, future.id],
  );
});

test("voiding a revision also voids its descendants and restores the original", () => {
  const a = event(1, "ball_in_play", { batter: "p", code: "S8", fielders: [], runsBattedIn: 0 });
  const b = event(2, "ball_in_play", { batter: "p", code: "D8", fielders: [], runsBattedIn: 0 }, { revisionOf: a.id });
  const c = event(3, "ball_in_play", { batter: "p", code: "T8", fielders: [], runsBattedIn: 0 }, { revisionOf: b.id });
  const voidB = event(4, "amendment", { targetSeq: b.seq, targetId: b.id, reason: "data_entry", replacement: null });
  assert.deepEqual(
    appliedEvents([a, b, c, voidB]).map((item) => item.id),
    [a.id, voidB.id],
  );
});

test("rulesFor uses game.start rules and the documented defaults", () => {
  assert.deepEqual(rulesFor([]), { ...DEFAULT_RULES });
  const start = event(1, "game.start", { rules: { innings: 7, mercy: { enabled: true, runs: 8, afterInning: 4 }, extraInnings: { enabled: false } } });
  const rules = rulesFor([start]);
  assert.equal(rules.innings, 7);
  assert.equal(rules.mercy, true);
  assert.equal(rules.mercyRuns, 8);
  assert.equal(rules.mercyAfterInning, 4);
  assert.equal(rules.extraInnings, false);
  assert.equal(rules.minimumInnings, 5);
});

test("finishEligibility distinguishes walk-off, home lead after top nine, and a visitor in the tenth", () => {
  const walkoff = fixture("walkoff-bottom-9");
  const walkState = foldGame(walkoff.events.filter((item) => item.type !== "game.end"));
  assert.equal(finishEligibility(walkState, rulesFor(walkoff.events)).canComplete, true);
  assert.equal(finishError(walkState, "completed", rulesFor(walkoff.events)), null);

  const homeLead = fixture("home-leads-after-top-9");
  const homeState = foldGame(homeLead.events);
  assert.equal(finishEligibility(homeState, rulesFor(homeLead.events)).canComplete, true);

  const visitor = fixture("extra-innings-visitor-leads");
  const visitorState = foldGame(visitor.events);
  const visitorRules = rulesFor(visitor.events);
  assert.equal(finishEligibility(visitorState, visitorRules).canComplete, false);
  assert.match(finishError(visitorState, "completed", visitorRules), /home team/i);

  const tied = fixture("shortened-five-tied");
  const tiedState = foldGame(tied.events);
  assert.match(finishError(tiedState, "shortened", rulesFor(tied.events)), /tie/i);
});

test("the mercy rule can shorten a game before the ordinary minimum", () => {
  const f = fixture("mercy-rule");
  const state = foldGame(f.events.filter((item) => item.type !== "game.end"));
  const rules = { ...rulesFor(f.events), minimumInnings: 8 };
  assert.equal(finishEligibility(state, rules).canShorten, true);
  assert.equal(finishError(state, "shortened", rules), null);
});

test("a shortened game after the top of the fifth with the home side ahead is legal", () => {
  const f = fixture("shortened-five-lead");
  const events = f.events.filter(
    (item) =>
      item.type !== "game.end" &&
      !(
        item.type === "inning.end" &&
        item.payload.inning === 5 &&
        item.payload.half === "bottom"
      ),
  );
  const state = foldGame(events);
  const rules = rulesFor(events);
  assert.equal(finishEligibility(state, rules).canShorten, true);
  assert.equal(finishError(state, "shortened", rules), null);
});

test("validateEvent rejects a resume unless the game is suspended", () => {
  const start = event(1, "game.start", {});
  const resume = event(2, "game.resume", {});
  assert.equal(validateEvent(foldGame([start]), resume).ok, false);

  const suspend = event(2, "game.suspend", { reason: "rain" });
  const liveResume = event(3, "game.resume", {});
  assert.equal(validateEvent(foldGame([start, suspend]), liveResume).ok, true);
});

test("linescore and box score agree with the state for every fixture", () => {
  for (const file of fs.readdirSync(FIXTURES).filter((name) => name.endsWith(".json"))) {
    const f = JSON.parse(fs.readFileSync(path.join(FIXTURES, file), "utf8"));
    const state = foldGame(f.events);
    const ls = linescore(f.events);
    const box = boxScore(f.events);
    assert.deepEqual(state.linescore, ls, `${file}: state linescore`);
    assert.deepEqual(box.home.linescore, ls.innings.map((row) => row.home), `${file}: home rows`);
    assert.deepEqual(box.away.linescore, ls.innings.map((row) => row.away), `${file}: away rows`);
    if (state.status !== "forfeit") {
      assert.equal(box.home.runs, state.score.home, `${file}: home runs`);
      assert.equal(box.away.runs, state.score.away, `${file}: away runs`);
    }
    if (state.status === "final") {
      // A final game may end mid-half (walk-off, called game). `game.end`
      // records those runs, so the closed innings must add up to the score.
      assert.equal(ls.homeTotal, state.score.home, `${file}: home linescore total`);
      assert.equal(ls.awayTotal, state.score.away, `${file}: away linescore total`);
    }
  }
});

test("box score never drops a lineup player with no plate appearance", () => {
  const f = fixture("single-derives-batter");
  const state = foldGame(f.events);
  const box = boxScore(f.events);
  for (const side of ["home", "away"]) {
    const lineup = state.lineups[side].battingOrder.map((slot) => slot.player);
    const ids = box[side].batting.map((line) => line.playerId);
    assert.deepEqual(ids, lineup, `${side} batting order`);
  }
});

test("seasonStats aggregates automatic home runs and forced walks from box lines", () => {
  const homeRun = fixture("solo-home-run");
  const walk = fixture("bases-loaded-walk");
  const stats = seasonStats([
    { homeTeam: "Home", awayTeam: "Away", events: homeRun.events },
    { homeTeam: "Home", awayTeam: "Away", events: walk.events },
  ]);
  assert.equal(stats.games, 2);
  const hitter = stats.batting.find((line) => line.playerId.endsWith("000000001001"));
  assert.ok(hitter, "away leadoff hitter");
  assert.equal(hitter.hr, 1);
  assert.equal(hitter.r, 2);
  assert.equal(hitter.h, 2);
  assert.equal(hitter.pa, 2);
  const walked = stats.batting.find((line) => line.playerId.endsWith("000000001004"));
  assert.ok(walked, "walked batter");
  assert.equal(walked.bb, 1);
  assert.equal(walked.rbi, 1);
  const pitcher = stats.pitching.find((line) => line.playerId.endsWith("000000001108"));
  assert.ok(pitcher, "home pitcher");
  assert.equal(pitcher.r, 2);
  assert.equal(pitcher.games, 2);
});

test("standings count only terminal games and preserve the API shape", () => {
  const pilot = fixture("pilot-201");
  const table = computeStandings([
    { homeTeam: "Faros", awayTeam: "Tiburones", state: foldGame(pilot.events) },
  ]);
  assert.equal(table.games, 1);
  const tiburones = table.teams.find((team) => team.team === "Tiburones");
  const faros = table.teams.find((team) => team.team === "Faros");
  assert.deepEqual(
    { w: tiburones.w, l: tiburones.l, runsFor: tiburones.runsFor, runsAgainst: tiburones.runsAgainst, pct: tiburones.pct },
    { w: 1, l: 0, runsFor: 1, runsAgainst: 0, pct: 1 },
  );
  assert.deepEqual(
    { w: faros.w, l: faros.l, runsFor: faros.runsFor, runsAgainst: faros.runsAgainst, pct: faros.pct },
    { w: 0, l: 1, runsFor: 0, runsAgainst: 1, pct: 0 },
  );
});

test("scorer helpers count PAs, pitches and the third-out undo pair", () => {
  const start = event(1, "game.start", {});
  const out1 = event(2, "ball_in_play", { batter: "a", code: "6-3/G", fielders: [], runsBattedIn: 0 });
  const out2 = event(3, "ball_in_play", { batter: "b", code: "6-3/G", fielders: [], runsBattedIn: 0 });
  const strike1 = event(4, "pitch", { pitchNo: 1, count: { balls: 0, strikes: 0 }, call: "S", batter: "c", pitcher: "p" });
  const strike2 = event(5, "pitch", { pitchNo: 2, count: { balls: 0, strikes: 1 }, call: "S", batter: "c", pitcher: "p" });
  const strikeout = event(6, "pitch", { pitchNo: 3, count: { balls: 0, strikes: 2 }, call: "C", batter: "c", pitcher: "p" });
  const end = event(7, "inning.end", { inning: 1, half: "top", runsScored: 0, outs: 3 });
  const events = [start, out1, out2, strike1, strike2, strikeout, end];

  assert.equal(countPlateAppearances(events), 3);
  assert.equal(nextPitchNumber(events), 4);
  const before = foldGame(events.slice(0, 5));
  assert.equal(outsAdded(before, strikeout), 1);
  assert.equal(outsAdded(before, out1), 1);
  assert.deepEqual(undoTargets(events).map((item) => item.id), [end.id, strikeout.id]);
});

test("interference awards first base without an out", () => {
  const start = event(1, "game.start", {});
  const ball = event(2, "pitch", {
    pitchNo: 1,
    count: { balls: 0, strikes: 0 },
    call: "B",
    batter: "a",
    pitcher: "p",
  });
  const interference = event(3, "interference", { batter: "a", kind: "catcher" });
  const events = [start, ball, interference];
  const before = foldGame([start, ball]);

  assert.equal(outsAdded(before, interference), 0);
  const state = foldGame(events);
  assert.equal(state.outs, 0);
  assert.equal(state.bases.first, "a");

  const box = boxScore(events);
  assert.equal(box.away.batting.find((line) => line.playerId === "a").pa, 1);
  assert.equal(box.home.pitching.find((line) => line.playerId === "p").outs, 0);
});

test("validation rejects inconsistent inning.end and non-forfeit game.end scores", () => {
  const bad = fixture("inning-end-inconsistent");
  const end = bad.events[bad.events.length - 1];
  const beforeEnd = foldGame(bad.events.filter((item) => item.seq < end.seq));
  const inning = validateInningEnd(beforeEnd, end);
  assert.equal(inning.ok, false);
  assert.match(inning.errors.join(" "), /scored 0/);

  const start = event(1, "game.start", {});
  const wrong = event(2, "game.end", { reason: "completed", finalScore: { home: 1, away: 0 } });
  assert.equal(validateGameEnd(foldGame([start]), wrong).ok, false);
  const forfeit = event(3, "game.end", { reason: "forfeit", finalScore: { home: 7, away: 0 } });
  assert.equal(validateGameEnd(foldGame([start]), forfeit).ok, true);
});
