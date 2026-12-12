// The game itself: levels, movement, the torch, the clock, the things you find in the
// dark. Pure state and rules — no DOM, no canvas — so the same code drives live play,
// the screenshot autopilot, and a Node smoke test. Time is simulated seconds, never the
// wall clock, so a staged scene always renders the same frame.
import { BEST_KEY, MAZE, PLAYER, RUN, SHARD_BONUS_SECONDS, TRAP_PENALTY_SECONDS } from './config.js';
import { mulberry32 } from './random.js';
import { findPath, generateLevel, neighbours } from './maze.js';

const cellKey = (x, y) => `${x},${y}`;
const edgeKey = (x, y, nx, ny) => `${x},${y}>${nx},${ny}`;

const DIR_BY_KEY = {
  n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0],
};

/** Sizes of one maze cell in pixels, and the maze area's top-left corner. */
export function mazeGeometry(maze) {
  const cell = Math.min(MAZE.width / maze.cols, MAZE.height / maze.rows);
  const ox = MAZE.x + (MAZE.width - cell * maze.cols) / 2;
  const oy = MAZE.y + (MAZE.height - cell * maze.rows) / 2;
  return { cell, ox, oy };
}

export function createGame(seed, audio) {
  const game = {
    seed,
    audio,
    screen: 'title',
    level: 1,
    maze: null,
    /** Player position in cell coordinates (0.5 = centre of a cell). */
    px: 0.5,
    py: 0.5,
    /** The cell the wisp is walking toward, or null when standing still. */
    target: null,
    /** Queued cells for click-to-move / autopilot walking. */
    pathQueue: [],
    /** Last direction key pressed while the wisp was busy. */
    queuedDir: null,
    explored: new Set(),
    /** Simulated seconds of the current level's run. */
    time: 0,
    moves: 0,
    stun: 0,
    keysHeld: new Set(),
    shardsGot: 0,
    runTime: 0,
    runMoves: 0,
    runShards: 0,
    levelStats: null,
    runStats: null,
    best: null,
    bumpedEdge: null,
    bumpedAt: -10,
  };
  try {
    const raw = window.localStorage.getItem(BEST_KEY);
    game.best = raw === null ? null : Number(raw);
  } catch {
    game.best = null;
  }

  /** Pixel centre of a maze cell. */
  game.cellCenter = (x, y) => {
    const g = mazeGeometry(game.maze);
    return [g.ox + (x + 0.5) * g.cell, g.oy + (y + 0.5) * g.cell];
  };

  /** The maze cell under a logical point, or null outside the maze area. */
  game.cellAtPoint = (x, y) => {
    const g = mazeGeometry(game.maze);
    const cx = Math.floor((x - g.ox) / g.cell);
    const cy = Math.floor((y - g.oy) / g.cell);
    if (cx < 0 || cy < 0 || cx >= game.maze.cols || cy >= game.maze.rows) return null;
    return [cx, cy];
  };

  game.playerCell = () => [Math.floor(game.px), Math.floor(game.py)];

  /** Edge keys of doors still locked: light and routes stop at them. */
  game.closedDoorEdges = () => {
    const out = new Set();
    if (game.maze === null) return out;
    for (const [key, door] of game.maze.doors) {
      if (!door.open) out.add(key);
    }
    return out;
  };

  /** Cells the torch reaches from the player: breadth-first through open passages. */
  game.explore = () => {
    const torch = RUN.torch[game.level - 1];
    const blocked = game.closedDoorEdges();
    const start = game.playerCell();
    const seen = new Map([[cellKey(start[0], start[1]), 0]]);
    const queue = [start];
    while (queue.length > 0) {
      const [x, y] = queue.shift();
      const depth = seen.get(cellKey(x, y));
      game.explored.add(cellKey(x, y));
      if (depth >= torch) continue;
      for (const [nx, ny] of neighbours(game.maze, x, y)) {
        const key = cellKey(nx, ny);
        if (seen.has(key)) continue;
        if (blocked.has(edgeKey(x, y, nx, ny))) continue;
        seen.set(key, depth + 1);
        queue.push([nx, ny]);
      }
    }
  };

  game.startLevel = (level) => {
    game.level = level;
    game.maze = generateLevel(level, game.seed, {
      sizes: RUN.sizes,
      shards: RUN.shards,
      doors: RUN.doors,
      traps: RUN.traps,
      rng: mulberry32,
    });
    game.px = 0.5;
    game.py = 0.5;
    game.target = null;
    game.pathQueue = [];
    game.queuedDir = null;
    game.explored = new Set();
    game.time = 0;
    game.moves = 0;
    game.stun = 0;
    game.keysHeld = new Set();
    game.shardsGot = 0;
    game.levelStats = null;
    game.screen = 'play';
    game.explore();
  };

  game.startRun = () => {
    game.runTime = 0;
    game.runMoves = 0;
    game.runShards = 0;
    game.runStats = null;
    game.startLevel(1);
  };

  game.toTitle = () => {
    if (game.maze === null) game.startLevel(1);
    game.screen = 'title';
    game.target = null;
    game.pathQueue = [];
  };

  game.restartLevel = () => {
    if (game.screen === 'play' || game.screen === 'level') game.startLevel(game.level);
  };

  game.toggleMute = () => {
    game.audio.toggleMuted();
  };

  /** Enter / click advances: title starts, a finished level continues, a finished run restarts. */
  game.confirm = () => {
    if (game.screen === 'title') game.startRun();
    else if (game.screen === 'level') game.startLevel(game.level + 1);
    else if (game.screen === 'run') game.startRun();
  };

  game.queueDirection = (dir) => {
    game.queuedDir = dir;
    game.pathQueue = [];
  };

  game.walkPath = (path) => {
    game.pathQueue = path;
    game.queuedDir = null;
  };

  /** Try one step from the player's cell in `dir` ([dx, dy]). Returns true if it moved. */
  game.tryStep = (dir) => {
    const [cx, cy] = game.playerCell();
    const nx = cx + dir[0];
    const ny = cy + dir[1];
    if (nx < 0 || ny < 0 || nx >= game.maze.cols || ny >= game.maze.rows) return false;
    const wallKey = dir[0] === 1 ? 'e' : dir[0] === -1 ? 'w' : dir[1] === 1 ? 's' : 'n';
    if (game.maze.cells[cy][cx][wallKey]) return false;
    const edge = edgeKey(cx, cy, nx, ny);
    const door = game.maze.doors.get(edge);
    if (door && !door.open) {
      if (!game.keysHeld.has(door.colour)) {
        game.bumpedEdge = edge;
        game.bumpedAt = game.time;
        return false;
      }
      game.keysHeld.delete(door.colour);
      door.open = true;
      const back = game.maze.doors.get(edgeKey(nx, ny, cx, cy));
      if (back) back.open = true;
      game.audio.door();
      game.explore();
    }
    game.target = [nx, ny];
    return true;
  };

  /** What the cell we just entered holds: shards, keys, traps, the exit. */
  game.arrive = () => {
    const [cx, cy] = game.playerCell();
    game.moves += 1;
    game.runMoves += 1;
    game.explore();
    for (const shard of game.maze.shards) {
      if (!shard.taken && shard.cell[0] === cx && shard.cell[1] === cy) {
        shard.taken = true;
        game.shardsGot += 1;
        game.audio.shard();
      }
    }
    for (const key of game.maze.keys) {
      if (!key.taken && key.cell[0] === cx && key.cell[1] === cy) {
        key.taken = true;
        game.keysHeld.add(key.colour);
        game.audio.key();
      }
    }
    for (const trap of game.maze.traps) {
      if (trap.armed && trap.cell[0] === cx && trap.cell[1] === cy) {
        trap.armed = false;
        game.time += TRAP_PENALTY_SECONDS;
        game.stun = PLAYER.trapStun;
        game.audio.trap();
      }
    }
    if (cx === game.maze.exit[0] && cy === game.maze.exit[1]) game.finishLevel();
  };

  game.finishLevel = () => {
    const bonus = game.shardsGot * SHARD_BONUS_SECONDS;
    game.runTime += Math.max(0, game.time - bonus);
    game.runShards += game.shardsGot;
    game.levelStats = {
      level: game.level,
      time: game.time,
      moves: game.moves,
      shards: game.shardsGot,
      shardTotal: game.maze.shards.length,
      bonus,
      runTime: game.runTime,
    };
    game.target = null;
    game.pathQueue = [];
    if (game.level >= RUN.levels) {
      game.runStats = {
        time: game.runTime,
        moves: game.runMoves,
        shards: game.runShards,
        shardTotal: RUN.shards.reduce((a, b) => a + b, 0),
        newBest: game.best === null || game.runTime < game.best,
      };
      if (game.runStats.newBest) {
        game.best = game.runTime;
        try {
          window.localStorage.setItem(BEST_KEY, String(game.runTime));
        } catch {
          // Storage unavailable: the best time just lives for this visit.
        }
      }
      game.screen = 'run';
      game.audio.fanfare();
    } else {
      game.screen = 'level';
      game.audio.win();
    }
  };

  /**
   * One fixed simulation step. `heldDir` is the direction currently held on the keyboard
   * (or null). The wisp walks toward its target cell; on arrival it picks the next step
   * from the click-path, the queued key press, or the held key, in that order.
   */
  game.update = (dt, heldDir) => {
    if (game.screen !== 'play' || game.maze === null) return;
    game.time += dt;
    if (game.stun > 0) {
      game.stun = Math.max(0, game.stun - dt);
      return;
    }
    if (game.target !== null) {
      const [tx, ty] = game.target;
      const dx = tx + 0.5 - game.px;
      const dy = ty + 0.5 - game.py;
      const dist = Math.hypot(dx, dy);
      const step = PLAYER.speed * dt;
      if (dist <= step) {
        game.px = tx + 0.5;
        game.py = ty + 0.5;
        game.target = null;
        game.arrive();
        if (game.screen !== 'play') return;
      } else {
        game.px += (dx / dist) * step;
        game.py += (dy / dist) * step;
      }
      return;
    }
    let next = null;
    if (game.pathQueue.length > 0) {
      const [nx, ny] = game.pathQueue[0];
      const [cx, cy] = game.playerCell();
      next = [nx - cx, ny - cy];
      game.pathQueue.shift();
    } else if (game.queuedDir !== null) {
      next = game.queuedDir;
      game.queuedDir = null;
    } else if (heldDir !== null) {
      next = heldDir;
    }
    if (next !== null) game.tryStep(next);
  };

  /**
   * The autopilot's next direction: toward the exit, or toward the key of the first locked
   * door on the route when one blocks it. Used only to stage screenshot scenes — the same
   * rules, the same steps, no shortcuts.
   */
  game.autopilotDirection = () => {
    const blocked = game.closedDoorEdges();
    const from = game.playerCell();
    const route = findPath(game.maze, from, game.maze.exit, blocked);
    if (route !== null && route.length > 1) {
      const [nx, ny] = route[1];
      return [nx - from[0], ny - from[1]];
    }
    // A locked door blocks the way: fetch its key first.
    for (const key of game.maze.keys) {
      if (key.taken) continue;
      const toKey = findPath(game.maze, from, key.cell, blocked);
      if (toKey !== null && toKey.length > 1) {
        const [nx, ny] = toKey[1];
        return [nx - from[0], ny - from[1]];
      }
    }
    // Key in hand but the door still shut: walk up to a locked door we hold the
    // key for, then step through it — stepping through is what opens it.
    for (const [edge, door] of game.maze.doors) {
      if (door.open || !game.keysHeld.has(door.colour)) continue;
      const [a, b] = edge.split('>');
      const [ax, ay] = a.split(',').map(Number);
      const [bx, by] = b.split(',').map(Number);
      const toDoor = findPath(game.maze, from, [ax, ay], blocked);
      if (toDoor !== null && toDoor.length > 1) {
        const [nx, ny] = toDoor[1];
        return [nx - from[0], ny - from[1]];
      }
      if (toDoor !== null && toDoor.length === 1) {
        return [bx - ax, by - ay];
      }
    }
    return null;
  };

  return game;
}

/** mm:ss.t for a simulated-seconds value, for the HUD and the result screens. */
export function formatTime(seconds) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const secs = total - minutes * 60;
  const whole = Math.floor(secs);
  const tenths = Math.floor((secs - whole) * 10);
  return `${String(minutes).padStart(2, '0')}:${String(whole).padStart(2, '0')}.${tenths}`;
}
