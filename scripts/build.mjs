// Builds the distributable artifacts from the JSON Schema source of truth:
//   dist/schema/*.schema.json   self-contained schemas
//   generated/ts/*.d.ts        TypeScript types
//   generated/python/olb_contract/{event,track,realtime}.py  Pydantic models
//
// Generated output is committed. CI re-runs this script and fails on a diff,
// so the published types cannot drift from the schemas.

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { compile } from "json-schema-to-typescript";
import { bundle, loadRegistry } from "./lib/bundle.mjs";

const execFileP = promisify(execFile);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const SCHEMA_DIR = path.join(ROOT, "schema");
const DIST_DIR = path.join(ROOT, "dist", "schema");
const TS_DIR = path.join(ROOT, "generated", "ts");
const PY_DIR = path.join(ROOT, "generated", "python", "olb_contract");
const PY_SCHEMA_DIR = path.join(PY_DIR, "schemas");
const DOMAIN_DIR = path.join(ROOT, "dist", "domain");
const TSC = path.join(ROOT, "node_modules", ".bin", "tsc");

const ROOTS = [
  { name: "event", id: "urn:olb:v1:event", language: "both" },
  { name: "track", id: "urn:olb:v1:track", language: "both" },
  { name: "realtime", id: "urn:olb:v1:realtime", language: "both" },
];

const GENERATED_HEADER =
  "GENERATED FILE - do not edit.\nSource: schema/*.schema.json. Rebuild with `npm run build`.\n";

// One toolchain version, pinned here and in pyproject.toml, so that generated
// output is reproducible on every machine.
const DATAMODEL_CODEGEN = "datamodel-code-generator==0.108.0";

// The generated `Event` union keeps only the known branches: consumers narrow
// it by `type`, and adding `| UnknownEvent` would erase every payload type.
// The `UnknownEvent` declaration is still generated; only the union member is
// dropped, from the TypeScript alias and the Python RootModel.
function knownOnlyEventUnion(body, indentation, terminator) {
  return body.replaceAll(`\n${indentation}| UnknownEvent${terminator}`, terminator);
}

async function findCodegen() {
  try {
    await execFileP("datamodel-codegen", ["--version"]);
    return (...args) => execFileP("datamodel-codegen", args);
  } catch {
    await execFileP("uv", [
      "tool",
      "run",
      "--from",
      DATAMODEL_CODEGEN,
      "datamodel-codegen",
      "--version",
    ]);
    return (...args) =>
      execFileP("uv", [
        "tool",
        "run",
        "--from",
        DATAMODEL_CODEGEN,
        "datamodel-codegen",
        ...args,
      ]);
  }
}

async function write(file, contents) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, contents, "utf8");
}

function json(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

async function main() {
  const registry = await loadRegistry(SCHEMA_DIR);
  await fs.rm(DIST_DIR, { recursive: true, force: true });
  await fs.mkdir(DIST_DIR, { recursive: true });
  await fs.mkdir(TS_DIR, { recursive: true });
  await fs.mkdir(PY_DIR, { recursive: true });

  const codegen = await findCodegen();

  for (const entry of ROOTS) {
    const bundled = bundle(registry, entry.id);
    const schemaPath = path.join(DIST_DIR, `${entry.name}.schema.json`);
    await write(schemaPath, json(bundled));

    // TypeScript
    let types = await compile(bundled, bundled.title ?? entry.name, {
      bannerComment: `/*\n * ${GENERATED_HEADER.replace(/\n/g, "\n * ")} */`,
      style: { singleQuote: false, bracketSpacing: true },
      enableConstEnums: true,
      format: true,
    });
    if (entry.name === "event") types = knownOnlyEventUnion(types, "  ", ";");
    await write(path.join(TS_DIR, `${entry.name}.d.ts`), types);

    // Python
    await codegen(
      "--input",
      schemaPath,
      "--input-file-type",
      "jsonschema",
      "--output",
      path.join(PY_DIR, `${entry.name}.py`),
      "--output-model-type",
      "pydantic_v2.BaseModel",
      "--target-python-version",
      "3.11",
      "--class-name",
      bundled.title ?? entry.name,
      "--use-title-as-name",
      "--use-standard-collections",
      "--use-union-operator",
      "--use-schema-description",
      "--field-constraints",
      "--disable-timestamp",
    );

    const pyFile = path.join(PY_DIR, `${entry.name}.py`);
    // Unlike the TypeScript `Event` alias, the Python RootModel may include
    // UnknownEvent: `parse_event` narrows it out at runtime.
    const body = await fs.readFile(pyFile, "utf8");
    await write(pyFile, `# ${GENERATED_HEADER.replace(/\n/g, "\n# ")}\n${body}`);

    // Python packages carry their own copy of the schemas so that runtime
    // validation does not depend on a filesystem layout outside the wheel.
    await write(path.join(PY_SCHEMA_DIR, `${entry.name}.schema.json`), json(bundled));
  }

  await write(path.join(PY_DIR, "__init__.py"), pythonIndex());

  const bundleOnly = bundle(registry, "urn:olb:v1:common");
  await write(path.join(DIST_DIR, "common.schema.json"), json(bundleOnly));
  await write(path.join(PY_SCHEMA_DIR, "common.schema.json"), json(bundleOnly));

  // The shared domain is plain TypeScript (no Node or DOM APIs), compiled to
  // ESM plus declarations so NestJS and Next.js consume the same code.
  await fs.rm(DOMAIN_DIR, { recursive: true, force: true });
  await execFileP(TSC, ["-p", path.join(ROOT, "domain", "tsconfig.json")]);

  console.log(`built ${ROOTS.length} schemas into dist/, generated/ts/, generated/python/`);
  console.log("built the shared domain into dist/domain/");
}

function pythonIndex() {
  return `# ${GENERATED_HEADER.replace(/\n/g, "\n# ")}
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
`;
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
