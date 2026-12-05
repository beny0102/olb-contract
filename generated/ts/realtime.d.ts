/*
 * GENERATED FILE - do not edit.
 * Source: schema/*.schema.json. Rebuild with `npm run build`.
 *  */

/**
 * One server-to-client frame of the live game stream, sent as Server-Sent Events (text/event-stream). Each `data:` line carries exactly one JSON object that matches this schema; SSE comments and retry hints are transport details, not frames. The server sends one `snapshot` on connect, a `state` frame after every append that advances `lastSeq`, and periodic `heartbeat` frames. Clients must ignore a frame whose `type` or fields they do not recognise, without closing the stream or clearing the board. A client that receives two state-bearing frames applies the one with the higher `lastSeq` and ignores the older one. There are no client-to-server frames: a reconnect is a new request and the server starts it with a fresh `snapshot`.
 */
export type RealtimeMessage = SnapshotMessage | StateMessage | HeartbeatMessage;
/**
 * UUIDv7: time-ordered, lowercase, RFC 9562. v4 identifiers are rejected on purpose so that the log stays sortable by creation time.
 */
export type Uuid = string;
export type HalfInning = "top" | "bottom";
export type TeamSide = "home" | "away";
/**
 * Scorekeeping position codes: 1 pitcher, 2 catcher, 3 first base, 4 second base, 5 third base, 6 shortstop, 7 left field, 8 center field, 9 right field; DH/PH/PR for designated hitter, pinch hitter, pinch runner.
 */
export type FieldingPosition = "1" | "2" | "3" | "4" | "5" | "6" | "7" | "8" | "9" | "DH" | "PH" | "PR";

/**
 * The first frame on a stream. `state` is the folded game state at the cursor. The current API always sends both `seq` and `lastSeq` with the same value; `lastSeq` may be absent in a projection that only carries `seq`, in which case `seq` is the cursor.
 */
export interface SnapshotMessage {
  type: "snapshot";
  gameId: Uuid;
  seq: number;
  lastSeq?: number;
  state: GameState;
  [k: string]: unknown;
}
/**
 * Derived game state, as sent in a realtime snapshot. This is a projection of the event log, never an input.
 */
export interface GameState {
  status: "scheduled" | "live" | "final" | "suspended" | "forfeit";
  inning: number;
  half: HalfInning;
  outs: number;
  count: Count;
  bases: Bases;
  score: Score;
  battingTeam: TeamSide;
  lastSeq: number;
  lineups?: {
    home: LineupState;
    away: LineupState;
    [k: string]: unknown;
  } | null;
  /**
   * Player currently at bat, when the batting order identifies one.
   */
  batter?: Uuid | null;
  /**
   * Player currently pitching for the fielding side.
   */
  pitcher?: Uuid | null;
  /**
   * Pitches thrown per player UUID. Updated by every pitch event.
   */
  pitchCounts?: {
    [k: string]: number;
  };
  rules?: RulesProfile | null;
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
/**
 * Runner occupancy. null means empty.
 */
export interface Bases {
  first: Uuid | null;
  second: Uuid | null;
  third: Uuid | null;
  [k: string]: unknown;
}
export interface Score {
  home: number;
  away: number;
  [k: string]: unknown;
}
/**
 * One side's batting order and current pitcher as folded from lineup.set and substitution.
 */
export interface LineupState {
  battingOrder: {
    player: Uuid;
    position: FieldingPosition;
    [k: string]: unknown;
  }[];
  pitcher?: Uuid;
  dh?: boolean;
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
/**
 * A state advance after an append. The current API sends `lastSeq` equal to `state.lastSeq`; when it is absent the cursor is `seq`. Clients apply it only when the cursor is greater than the one they already rendered.
 */
export interface StateMessage {
  type: "state";
  gameId: Uuid;
  seq: number;
  lastSeq?: number;
  state: GameState;
  [k: string]: unknown;
}
/**
 * Keeps proxies and idle connections alive without inventing game state. It repeats the last delivered cursor and never changes the rendered board.
 */
export interface HeartbeatMessage {
  type: "heartbeat";
  gameId: Uuid;
  seq: number;
  lastSeq: number;
  [k: string]: unknown;
}
