# GENERATED FILE - do not edit.
# Source: schema/*.schema.json. Rebuild with `npm run build`.
# 
"""Typed models and runtime validation for the Open League Baseball contract."""

from __future__ import annotations

import json
from pathlib import Path

from jsonschema import Draft202012Validator, FormatChecker

from .event import Event, UnknownEvent
from .realtime import RealtimeMessage
from .track import Track

__all__ = [
    "CONTRACT_VERSION",
    "Event",
    "KNOWN_EVENT_TYPES",
    "PRIVATE_FIELDS",
    "RealtimeMessage",
    "SCHEMA_VERSION",
    "Track",
    "UnknownEvent",
    "UnknownEventTypeError",
    "is_known_event_type",
    "load_schema",
    "parse_any_event",
    "parse_event",
    "validate",
]

# Version of the package. Mirrors pyproject.toml; a test keeps the two in sync.
CONTRACT_VERSION = "0.4.0"
# Version of the wire schema family. Part of every media type.
SCHEMA_VERSION = "1"

_SCHEMA_DIR = Path(__file__).parent / "schemas"
_VALIDATORS: dict[str, Draft202012Validator] = {}


def load_schema(name: str = "event") -> dict:
    """Load one of the bundled, self-contained schemas: event, track, realtime, common."""
    path = _SCHEMA_DIR / f"{name}.schema.json"
    if not path.is_file():
        raise FileNotFoundError(f"unknown schema: {name}")
    return json.loads(path.read_text(encoding="utf-8"))


def validate(document: dict, schema: str = "event") -> None:
    """Raise jsonschema.ValidationError if the document does not match the wire contract."""
    validator = _VALIDATORS.get(schema)
    if validator is None:
        validator = Draft202012Validator(load_schema(schema), format_checker=FormatChecker())
        _VALIDATORS[schema] = validator
    validator.validate(document)


def _known_type(branch: dict) -> str | None:
    for part in branch.get("allOf", []):
        value = part.get("properties", {}).get("type", {}).get("const")
        if isinstance(value, str):
            return value
    return None


KNOWN_EVENT_TYPES: tuple[str, ...] = tuple(
    type_name
    for type_name in (_known_type(branch) for branch in load_schema("event")["oneOf"])
    if type_name is not None
)


def is_known_event_type(value: object) -> bool:
    """True when *value* is one of the event types this version defines."""
    return value in KNOWN_EVENT_TYPES


class UnknownEventTypeError(Exception):
    """A well-formed event whose type was added by a later minor version."""

    def __init__(self, event: UnknownEvent) -> None:
        super().__init__(
            f'unknown olb.event/1 type "{event.type}"; this version defines '
            f"{len(KNOWN_EVENT_TYPES)} types. Use parse_any_event() to read events "
            "added by a later minor version."
        )
        self.event = event


def parse_event(document: dict):
    """Validate and return the typed known-event union member.

    Raises UnknownEventTypeError when the envelope is valid but the type is
    unknown, so callers cannot silently fold an opaque payload.
    """
    validate(document, "event")
    event = Event.model_validate(document).root
    if isinstance(event, UnknownEvent):
        raise UnknownEventTypeError(event)
    return event


def parse_any_event(document: dict) -> Event | UnknownEvent:
    """Validate and return any event, known type or not."""
    validate(document, "event")
    return Event.model_validate(document).root


def _collect_private_fields() -> dict[str, list[str]]:
    schema = load_schema("event")
    defs = schema["$defs"]

    def walk(node: dict, prefix: str, found: set[str], depth: int = 0) -> None:
        if not isinstance(node, dict) or depth > 30:
            return
        ref = node.get("$ref")
        if isinstance(ref, str) and ref.startswith("#/$defs/"):
            walk(defs[ref[len("#/$defs/"):]], prefix, found, depth + 1)
        if node.get("x-olb-private") is True and prefix:
            found.add(prefix)
            return
        for part in node.get("allOf", []):
            walk(part, prefix, found, depth + 1)
        for key, child in node.get("properties", {}).items():
            walk(child, f"{prefix}.{key}" if prefix else key, found, depth + 1)
        if "items" in node:
            walk(node["items"], f"{prefix}[]", found, depth + 1)

    fields: dict[str, list[str]] = {}
    for branch in schema["oneOf"]:
        type_name = _known_type(branch)
        if type_name is None:
            continue
        found: set[str] = set()
        parts = branch.get("allOf", [])
        if parts:
            walk(parts[0], "", found)  # envelope
        for part in parts:
            payload = part.get("properties", {}).get("payload")
            if payload is not None:
                walk(payload, "payload", found)
        fields[type_name] = sorted(found)
    return fields


PRIVATE_FIELDS: dict[str, list[str]] = _collect_private_fields()
