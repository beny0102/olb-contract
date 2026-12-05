import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  appliedEvents,
  boxScore,
  computeStandings,
  finishEligibility,
  foldGame,
  linescore,
  rulesFor,
  validateGameEnd,
  validateInningEnd,
} from "../dist/domain/index.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FIXTURES = path.join(ROOT, "fixtures", "games");

function files() {
  return fs
    .readdirSync(FIXTURES)
    .filter((file) => file.endsWith(".json"))
    .sort();
}

function read(name) {
  return JSON.parse(fs.readFileSync(path.join(FIXTURES, name), "utf8"));
}

function isObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function subset(actual, expected, where) {
  if (Array.isArray(expected)) {
    assert.ok(Array.isArray(actual), `${where}: expected an array`);
    assert.equal(actual.length, expected.length, `${where}: array length`);
    expected.forEach((item, index) => subset(actual[index], item, `${where}[${index}]`));
    return;
  }
  if (isObject(expected)) {
    assert.ok(isObject(actual), `${where}: expected an object`);
    for (const [key, value] of Object.entries(expected)) {
      assert.ok(key in actual, `${where}.${key}: missing`);
      subset(actual[key], value, `${where}.${key}`);
    }
    return;
  }
  assert.deepEqual(actual, expected, where);
}

function get(context, dotted) {
  return dotted.split(".").reduce((value, key) => {
    if (value === null || value === undefined) return undefined;
    return value[/^\d+$/.test(key) ? Number(key) : key];
  }, context);
}

test("golden fixtures cover the required edge cases", () => {
  const names = new Set(files().map((file) => file.replace(/\.json$/, "")));
  for (const required of [
    "pilot-201",
    "seedfull",
    "rotation-12-lineup",
    "rotation-10-lineup",
    "rotation-11-lineup",
    "single-derives-batter",
    "solo-home-run",
    "grand-slam",
    "bases-loaded-walk",
    "bases-loaded-hbp",
    "intentional-walk-0-0",
    "runner-scores",
    "amendment-targetid-stale-seq",
    "revision-chain-voided",
    "inning-end-inconsistent",
    "walkoff-bottom-9",
    "home-leads-after-top-9",
    "extra-innings-tied",
    "extra-innings-visitor-leads",
    "shortened-five-lead",
    "shortened-five-tied",
    "rules-seven-innings",
    "mercy-rule",
    "forfeit-official-score",
    "suspend-resume",
    "resume-without-suspension",
    "unknown-event-ignored",
  ]) {
    assert.ok(names.has(required), `missing fixture ${required}`);
  }
});

for (const file of files()) {
  test(`fixture ${file}`, () => {
    const fixture = read(file);
    assert.ok(fixture.name, "name");
    assert.ok(fixture.description, "description");
    assert.ok(Array.isArray(fixture.events), "events");
    assert.ok(fixture.expected, "expected");

    const events = fixture.events;
    const state = foldGame(events);
    const box = boxScore(events);
    const ls = linescore(events);
    const applied = appliedEvents(events).map((event) => event.id);
    const rules = rulesFor(events);
    const preEnd = events.filter((event) => event.type !== "game.end");
    const finish = finishEligibility(foldGame(preEnd), rules);

    const context = {
      state,
      linescore: ls,
      boxScore: box,
      appliedEventIds: applied,
      rules,
      finish,
      validation: {},
    };

    if (fixture.expected.validation) {
      for (const [kind, spec] of Object.entries(fixture.expected.validation)) {
        const target = events.find((event) => event.seq === spec.targetSeq);
        assert.ok(target, `${kind}: target seq ${spec.targetSeq}`);
        const before = foldGame(events.filter((event) => event.seq < spec.targetSeq));
        const result =
          kind === "inningEnd"
            ? validateInningEnd(before, target)
            : kind === "gameEnd"
              ? validateGameEnd(before, target)
              : null;
        assert.ok(result, `${kind}: unknown validation kind`);
        context.validation[kind] = result;
        assert.equal(result.ok, spec.ok, `${kind}: ok`);
        for (const fragment of spec.errors ?? []) {
          assert.ok(
            result.errors.some((error) => error.includes(fragment)),
            `${kind}: expected an error containing ${JSON.stringify(fragment)}, got ${JSON.stringify(result.errors)}`,
          );
        }
      }
    }

    subset(state, fixture.expected.state, `${fixture.name}.state`);
    if (fixture.expected.linescore) {
      subset(ls, fixture.expected.linescore, `${fixture.name}.linescore`);
    }
    if (fixture.expected.boxScore) {
      subset(box, fixture.expected.boxScore, `${fixture.name}.boxScore`);
    }
    if (fixture.expected.finish) {
      subset(finish, fixture.expected.finish, `${fixture.name}.finish`);
    }
    if (fixture.expected.rules) {
      assert.deepEqual(rules, fixture.expected.rules, `${fixture.name}.rules`);
    }
    if (fixture.expected.appliedEventIds) {
      assert.deepEqual(applied, fixture.expected.appliedEventIds, `${fixture.name}.appliedEventIds`);
    }
    if (fixture.expected.standings) {
      const standing = computeStandings([
        {
          homeTeam: fixture.expected.standings.homeTeam,
          awayTeam: fixture.expected.standings.awayTeam,
          state,
        },
      ]);
      subset(
        standing,
        fixture.expected.standings.expected,
        `${fixture.name}.standings`,
      );
    }

    for (const check of fixture.checks ?? []) {
      const actual = get(context, check.path);
      if ("equals" in check) {
        assert.deepEqual(actual, check.equals, `${fixture.name}: ${check.path}`);
      }
    }
  });
}
