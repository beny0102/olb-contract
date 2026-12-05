/*
 * GENERATED FILE - do not edit.
 * Source: schema/*.schema.json. Rebuild with `npm run build`.
 *  */

/**
 * One entry in a game's append-only event log. The union is discriminated by `type`; envelope fields are shared by every branch. A known `type` is validated strictly against its branch. An unknown `type` that follows the event name pattern is accepted as an envelope with an object payload, so a log written by a later minor version survives a read by an older consumer.
 */
export type Event =
  | GameStartEvent
  | GameEndEvent
  | LineupSetEvent
  | SubstitutionEvent
  | PitchEvent
  | BallInPlayEvent
  | RunnerEvent
  | InningEndEvent
  | DiscrepancyEvent
  | AmendmentEvent
  | NoteEvent
  | InterferenceEvent
  | EjectionEvent
  | GameSuspendEvent
  | GameResumeEvent;
export type GameStartEvent = Envelope & {
  type: "game.start";
  payload: GameStartPayload;
  [k: string]: unknown;
};
/**
 * UUIDv7: time-ordered, lowercase, RFC 9562. v4 identifiers are rejected on purpose so that the log stays sortable by creation time.
 */
export type Uuid = string;
/**
 * RFC 3339 timestamp with an explicit offset. UTC (Z) is preferred.
 */
export type Timestamp = string;
/**
 * Where the data came from. Drives the authority rules in the whitepaper (7.2).
 */
export type Source = "human" | "sim" | "vision" | "import";
/**
 * Producer's confidence. Human assertions are 1. Estimated or measured values are lower.
 */
export type Confidence = number;
export type GameEndEvent = Envelope & {
  type: "game.end";
  payload: GameEndPayload;
  [k: string]: unknown;
};
export type LineupSetEvent = Envelope & {
  type: "lineup.set";
  payload: LineupSetPayload;
  [k: string]: unknown;
};
export type TeamSide = "home" | "away";
/**
 * Scorekeeping position codes: 1 pitcher, 2 catcher, 3 first base, 4 second base, 5 third base, 6 shortstop, 7 left field, 8 center field, 9 right field; DH/PH/PR for designated hitter, pinch hitter, pinch runner.
 */
export type FieldingPosition = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "DH" | "PH" | "PR";
export type SubstitutionEvent = Envelope & {
  type: "substitution";
  payload: SubstitutionPayload;
  [k: string]: unknown;
};
export type PitchEvent = Envelope & {
  type: "pitch";
  payload: PitchPayload;
  [k: string]: unknown;
};
export type BallInPlayEvent = Envelope & {
  type: "ball_in_play";
  payload: BallInPlayPayload;
  [k: string]: unknown;
};
export type RunnerEvent = Envelope & {
  type: "runner";
  payload: RunnerPayload;
  [k: string]: unknown;
};
export type InningEndEvent = Envelope & {
  type: "inning.end";
  payload: InningEndPayload;
  [k: string]: unknown;
};
export type HalfInning = "top" | "bottom";
export type DiscrepancyEvent = Envelope & {
  type: "discrepancy";
  payload: DiscrepancyPayload;
  [k: string]: unknown;
};
export type AmendmentEvent = Envelope & {
  type: "amendment";
  payload: AmendmentPayload;
  [k: string]: unknown;
};
export type NoteEvent = Envelope & {
  type: "note";
  payload: NotePayload;
  [k: string]: unknown;
};
export type InterferenceEvent = Envelope & {
  type: "interference";
  payload: InterferencePayload;
  [k: string]: unknown;
};
export type EjectionEvent = Envelope & {
  type: "ejection";
  payload: EjectionPayload;
  [k: string]: unknown;
};
export type GameSuspendEvent = Envelope & {
  type: "game.suspend";
  payload: GameSuspendPayload;
  [k: string]: unknown;
};
export type GameResumeEvent = Envelope & {
  type: "game.resume";
  payload: GameResumePayload;
  [k: string]: unknown;
};
/**
 * An event whose `type` this version does not know. The envelope is still validated and the payload must be an object, but no payload field is interpreted. Consumers must skip it when folding state, log it, and keep it in the log. This is how a later minor version adds event types without breaking an older reader.
 */
export type UnknownEvent = Envelope & {
  /**
   * Lowercase dot-separated event name. Known types are excluded so that they are never validated as opaque events.
   */
  type: string;
  payload: {
    [k: string]: unknown;
  };
  [k: string]: unknown;
};

/**
 * Fields present on every event, regardless of type.
 */
export interface Envelope {
  contract: "olb.event/1";
  id: Uuid;
  gameId: Uuid;
  /**
   * Dense, gap-free, assigned by the single writer holding the game lock.
   */
  seq: number;
  occurredAt: Timestamp;
  recordedAt: Timestamp;
  source: Source;
  confidence?: Confidence;
  actor: Actor;
  /**
   * Set when this event corrects an earlier one. The original is never mutated.
   */
  revisionOf?: Uuid | null;
  [k: string]: unknown;
}
/**
 * Who or what produced an event.
 */
export interface Actor {
  kind: "user" | "service" | "system";
  id: string;
  [k: string]: unknown;
}
export interface GameStartPayload {
  venue?: string;
  fieldCondition?: "dry" | "wet" | "unknown";
  /**
   * @maxItems 6
   */
  umpires?:
    | []
    | [
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        }
      ]
    | [
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        }
      ]
    | [
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        }
      ]
    | [
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        }
      ]
    | [
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        }
      ]
    | [
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        },
        {
          name: string;
          role?: "plate" | "first" | "second" | "third" | "left" | "right";
          [k: string]: unknown;
        }
      ];
  startedAt?: Timestamp;
  home?: TeamDescriptor;
  away?: TeamDescriptor;
  rules?: RulesProfile;
  [k: string]: unknown;
}
/**
 * Display identity of a team in this game. `teamSeasonId` is the season-scoped registration, not a permanent franchise id.
 */
export interface TeamDescriptor {
  name: string;
  teamSeasonId?: Uuid;
  [k: string]: unknown;
}
/**
 * Game-specific playing rules pinned by game.start.
 */
export interface RulesProfile {
  innings?: number;
  mercy?: boolean;
  inningLimit?: number | null;
  dh?: boolean;
  courtesyRunner?: boolean;
  pitchLimit?: number | null;
  extraInningsPlacedRunner?: boolean;
  [k: string]: unknown;
}
export interface GameEndPayload {
  /**
   * `completed` and `shortened` are final results. `forfeit` is final. `suspended`, `rain`, `darkness` and `other` end the game in a suspended state that `game.resume` can continue; `rain` and `darkness` are the historical spellings and must not be read as final.
   */
  reason: "completed" | "shortened" | "forfeit" | "suspended" | "rain" | "darkness" | "other";
  finalScore: Score;
  [k: string]: unknown;
}
export interface Score {
  home: number;
  away: number;
  [k: string]: unknown;
}
export interface LineupSetPayload {
  team: TeamSide;
  /**
   * @minItems 9
   * @maxItems 12
   */
  battingOrder:
    | [
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position: FieldingPosition;
          [k: string]: unknown;
        }
      ];
  pitcher?: Uuid;
  /**
   * True when the side bats with a designated hitter.
   */
  dh?: boolean;
  [k: string]: unknown;
}
export interface SubstitutionPayload {
  team: TeamSide;
  playerIn: Uuid;
  playerOut: Uuid;
  position: FieldingPosition;
  battingSlot: number;
  reason?: "injury" | "tactical" | "pitch_count" | "courtesy" | "reentry" | "other";
  /**
   * Marks a re-entry into the same batting slot. Complements reason `reentry`.
   */
  reentry?: boolean;
  [k: string]: unknown;
}
export interface PitchPayload {
  /**
   * Producer-assigned pitch sequence number, informative only. The fold derives its own count from the calls.
   */
  pitchNo: number;
  batter: Uuid;
  pitcher: Uuid;
  count: Count;
  /**
   * Retrosheet pitch-sequence subset: ball, called strike, swinging strike, foul, foul tip, in play, pitchout, swinging on pitchout, hit by pitch, intentional ball.
   */
  call: "B" | "C" | "S" | "F" | "T" | "X" | "P" | "Q" | "H" | "I";
  /**
   * Free-form pitch classification (FF, SL, CU, CH...). Stored verbatim; no vocabulary is enforced in v1.
   */
  pitchType?: string;
  trackRef?: Uuid;
  [k: string]: unknown;
}
/**
 * Ball-strike count at the moment the event was recorded.
 */
export interface Count {
  balls: number;
  strikes: number;
  [k: string]: unknown;
}
export interface BallInPlayPayload {
  batter: Uuid;
  /**
   * Retrosheet-style event code with modifiers, e.g. S8, D7/L, HR/F, E5/G, FC6, 6-3/G, SAC, DP. When `runnersAdvanced` has no entry for the batter, the code prefix determines the batter's destination; see the README semantics table.
   */
  code: string;
  description?: string;
  /**
   * @maxItems 9
   */
  fielders?:
    | []
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          position?: FieldingPosition;
          role: "assist" | "putout" | "error";
          [k: string]: unknown;
        }
      ];
  runsBattedIn: number;
  /**
   * Every runner whose base changed, including the batter when the batter reached base. An explicit batter entry (`from: "B"`) is authoritative. When it is absent, the batter is out unless the code prefix derives a base: 1B/S<n> to first, 2B/D<n> to second, 3B/T<n> to third, HR to home, E to first, FC to first.
   *
   * @maxItems 4
   */
  runnersAdvanced?:
    | []
    | [
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        }
      ]
    | [
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        },
        {
          player: Uuid;
          from: "1" | "2" | "3" | "B";
          to: "1" | "2" | "3" | "B" | "H";
          on?: "hit" | "error" | "walk" | "sacrifice" | "steal" | "wild_pitch" | "passed_ball" | "balk" | "other";
          [k: string]: unknown;
        }
      ];
  trackRef?: Uuid;
  /**
   * Verbatim input as received, retained so a parser bug is recoverable without re-watching video.
   */
  raw?: string;
  [k: string]: unknown;
}
export interface RunnerPayload {
  player: Uuid;
  from: "1" | "2" | "3" | "bench";
  to: "1" | "2" | "3" | "H";
  kind: "steal" | "caught_stealing" | "pickoff" | "wild_pitch" | "passed_ball" | "balk" | "placed" | "other";
  out: boolean;
  [k: string]: unknown;
}
export interface InningEndPayload {
  inning: number;
  half: HalfInning;
  runsScored: number;
  /**
   * Outs recorded in the half at retirement, including the third out. Live `gameState.outs` is capped at 2; only this event advances the half.
   */
  outs: number;
  [k: string]: unknown;
}
/**
 * A machine/human conflict awaiting review. A `resolved` discrepancy must say how it was resolved; an `open` one may omit the resolution.
 */
export interface DiscrepancyPayload {
  targetSeq: number;
  field: string;
  humanValue?: unknown;
  machineValue?: unknown;
  status: "open" | "resolved";
  resolution?: string;
  [k: string]: unknown;
}
/**
 * Append-only correction of an earlier event. `targetId` identifies the amended event when present and is authoritative; `targetSeq` remains for compatibility. Consumers must enforce the cross-event rules in the README: the target exists in the same game, precedes the amendment, is not itself an amendment cycle, and `revisionOf` points into the same game.
 */
export interface AmendmentPayload {
  /**
   * Position of the amended event in this game's log. Advisory when `targetId` is present.
   */
  targetSeq: number;
  targetId?: Uuid;
  reason: "data_entry" | "rule_misapplication" | "official_scoring" | "video_review" | "other";
  note?: string;
  /**
   * Deprecated: producers send null here and it will be removed in a later major. To replace an event, append a corrected event whose envelope `revisionOf` names the event it supersedes.
   */
  replacement?: null;
  [k: string]: unknown;
}
export interface NotePayload {
  text: string;
  /**
   * @maxItems 10
   */
  tags?:
    | []
    | [string]
    | [string, string]
    | [string, string, string]
    | [string, string, string, string]
    | [string, string, string, string, string]
    | [string, string, string, string, string, string]
    | [string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string]
    | [string, string, string, string, string, string, string, string, string, string];
  [k: string]: unknown;
}
/**
 * Batter interference that awards first base and advances forced runners.
 */
export interface InterferencePayload {
  batter: Uuid;
  kind: "catcher" | "obstruction" | "other";
  fielder?: Uuid;
  description?: string;
  [k: string]: unknown;
}
/**
 * Removes a person from the game. Audit only; the fold does not change state.
 */
export interface EjectionPayload {
  person: Uuid;
  role: "player" | "coach" | "manager" | "umpire" | "other";
  reason: string;
  [k: string]: unknown;
}
/**
 * Interrupts a live game in place; the fold sets status `suspended` and keeps the half, count and bases. The next event must be `game.resume` before play continues.
 */
export interface GameSuspendPayload {
  reason: string;
  at?: Timestamp;
  [k: string]: unknown;
}
/**
 * Continues a suspended game. Valid only when the current status is `suspended`; the fold sets status `live` and leaves the rest of the state untouched.
 */
export interface GameResumePayload {
  at?: Timestamp;
  [k: string]: unknown;
}
