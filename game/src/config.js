// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// Lumen Labyrinth: a torch-lit maze. The player is a wisp of light; the maze is dark until
// explored, the exit shines a beacon through the dark, and the minimap fills in as you go.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** Maze area on the canvas: HUD bar on top, minimap panel top-right. */
export const MAZE = { x: 24, y: 84, width: 1000, height: 612 };
export const MINIMAP = { x: 1056, y: 96, width: 200, height: 200 };

export const PLAYER = {
  /** Cells crossed per second while walking. */
  speed: 5.2,
  radius: 0.34,
  /** Seconds a trap stuns the wisp. */
  trapStun: 0.6,
};

/** How many levels one run holds, and how the maze grows with them. */
export const RUN = {
  levels: 5,
  /** [cols, rows] per level, 1-based. */
  sizes: [[13, 9], [15, 10], [17, 11], [19, 12], [21, 13]],
  /** Torch radius in cells per level: the dark closes in as the maze grows. */
  torch: [4, 4, 3, 3, 3],
  /** Lumen shards hidden per level. */
  shards: [4, 5, 6, 7, 8],
  /** Locked doors per level (each needs its own key). */
  doors: [1, 1, 2, 2, 3],
  /** Ember trap tiles per level. */
  traps: [2, 3, 4, 5, 6],
};

/** Seconds added to the run clock when the wisp steps on an ember trap. */
export const TRAP_PENALTY_SECONDS = 5;
/** Seconds of bonus taken off the clock for a finished level's leftover shards. */
export const SHARD_BONUS_SECONDS = 2;

export const PALETTE = {
  backdrop: '#0d1020',
  panel: '#161b31',
  panelEdge: '#2b3358',
  floor: '#252e52',
  floorSeen: '#2e3a68',
  floorAlt: '#2a345e',
  wall: '#5a6ca8',
  wallTop: '#8ba0dd',
  wallEdge: '#2c355e',
  unseen: '#070912',
  player: '#ffd166',
  playerGlow: '#ffedb0',
  exit: '#2ee6a8',
  exitGlow: '#8ff5d2',
  shard: '#7ef0ff',
  key: '#ffb454',
  door: '#c98bff',
  trap: '#ff5a3c',
  text: '#eef1f5',
  muted: '#8b93a3',
  gold: '#f2c94c',
  danger: '#ff6b5e',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best total run time is kept between visits (this browser only). */
export const BEST_KEY = 'lumen-labyrinth.best-seconds';
