import json
import pathlib
import tomllib

import pytest
from jsonschema import Draft202012Validator, FormatChecker

from olb_contract import (
    CONTRACT_VERSION,
    KNOWN_EVENT_TYPES,
    PRIVATE_FIELDS,
    SCHEMA_VERSION,
    UnknownEventTypeError,
    is_known_event_type,
    load_schema,
    parse_any_event,
    parse_event,
    validate,
)

ROOT = pathlib.Path(__file__).resolve().parents[1]
FIXTURES = ROOT / "fixtures"


def read(relative: str) -> dict:
    return json.loads((ROOT / relative).read_text(encoding="utf-8"))


MANIFEST = read("fixtures/manifest.json")
VALIDATORS = {
    name: Draft202012Validator(load_schema(name), format_checker=FormatChecker())
    for name in ("event", "track", "realtime")
}


@pytest.mark.parametrize("entry", MANIFEST["valid"], ids=lambda e: e["file"])
def test_accepts_valid_fixture(entry):
    document = read(f"fixtures/valid/{entry['file']}")
    assert not list(VALIDATORS[entry["schema"]].iter_errors(document))


@pytest.mark.parametrize("entry", MANIFEST["invalid"], ids=lambda e: e["file"])
def test_rejects_invalid_fixture(entry):
    document = read(f"fixtures/invalid/{entry['file']}")
    assert list(VALIDATORS[entry["schema"]].iter_errors(document))


@pytest.mark.parametrize("entry", MANIFEST["forward"], ids=lambda e: e["file"])
def test_accepts_forward_compatible_fixture(entry):
    document = read(f"fixtures/forward/{entry['file']}")
    assert not list(VALIDATORS[entry["schema"]].iter_errors(document))


def test_package_and_runtime_versions_agree():
    project = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))["project"]
    assert CONTRACT_VERSION == project["version"]
    assert SCHEMA_VERSION == "1"


def test_event_fixtures_use_unique_ids_and_per_game_seqs():
    events = [
        read(f"fixtures/{directory}/{entry['file']}")
        for directory in ("valid", "forward")
        for entry in MANIFEST[directory]
        if entry["schema"] == "event"
    ]
    assert len({event["id"] for event in events}) == len(events)
    assert len({(event["gameId"], event["seq"]) for event in events}) == len(events)


def test_typed_models_match_the_bundled_schemas():
    document = read("fixtures/valid/event-pitch-human.json")
    event = parse_event(document)
    assert event.type == "pitch"
    assert event.payload.call.value == "S"
    assert event.seq == 148


def test_validate_raises_on_bad_document():
    document = read("fixtures/invalid/event-bad-pitch-call.json")
    with pytest.raises(Exception):
        validate(document, "event")


def test_known_event_types():
    assert len(KNOWN_EVENT_TYPES) == 15
    assert "game.start" in KNOWN_EVENT_TYPES
    assert is_known_event_type("pitch")
    assert not is_known_event_type("statcast.measurement")
    assert not is_known_event_type(None)


def test_unknown_type_parses_only_through_parse_any_event():
    document = read("fixtures/forward/event-unknown-type.json")
    validate(document, "event")
    event = parse_any_event(document)
    assert event.type == "statcast.measurement"
    assert event.payload["spinRate"] == 2310
    with pytest.raises(UnknownEventTypeError) as raised:
        parse_event(document)
    assert raised.value.event.type == "statcast.measurement"
    assert raised.value.event.payload["spinRate"] == 2310


def test_invalid_event_is_rejected_even_for_an_unknown_type():
    document = read("fixtures/forward/event-unknown-type.json")
    del document["actor"]
    with pytest.raises(Exception):
        parse_any_event(document)


def test_private_fields_are_derived_from_schema_annotations():
    assert PRIVATE_FIELDS["note"] == ["actor.id", "payload.tags", "payload.text"]
    assert PRIVATE_FIELDS["game.start"] == ["actor.id", "payload.umpires[].name"]
    assert PRIVATE_FIELDS["ball_in_play"] == [
        "actor.id",
        "payload.description",
        "payload.raw",
    ]
    assert PRIVATE_FIELDS["interference"] == ["actor.id", "payload.description"]
    assert PRIVATE_FIELDS["amendment"] == ["actor.id", "payload.note"]
    assert PRIVATE_FIELDS["pitch"] == ["actor.id"]
    assert sorted(PRIVATE_FIELDS) == sorted(KNOWN_EVENT_TYPES)
