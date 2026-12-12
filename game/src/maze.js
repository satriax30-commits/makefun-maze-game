// Maze generation and pathfinding. A maze is a grid of cells; each cell holds four walls
// (n/e/s/w, true = wall standing). Generation is a recursive backtracker, so every maze is
// a perfect maze: exactly one route between any two cells before doors are added. Doors,
// keys, shards and traps are placed afterwards, always on cells the solver can reach.
import { randInt, randPick, shuffled } from './random.js';

/** Directions with their wall flag, delta and opposite flag. */
export const DIRS = [
  { key: 'n', dx: 0, dy: -1, opp: 's' },
  { key: 'e', dx: 1, dy: 0, opp: 'w' },
  { key: 's', dx: 0, dy: 1, opp: 'n' },
  { key: 'w', dx: -1, dy: 0, opp: 'e' },
];

const cellKey = (x, y) => `${x},${y}`;
const edgeKey = (x, y, nx, ny) => `${x},${y}>${nx},${ny}`;

/** A fresh grid of cells with all four walls standing. */
function blankGrid(cols, rows) {
  const cells = [];
  for (let y = 0; y < rows; y += 1) {
    const row = [];
    for (let x = 0; x < cols; x += 1) row.push({ n: true, e: true, s: true, w: true });
    cells.push(row);
  }
  return cells;
}

/** Carve a perfect maze with a recursive backtracker driven by `rng`. */
function carve(cols, rows, rng) {
  const cells = blankGrid(cols, rows);
  const seen = new Set([cellKey(0, 0)]);
  const stack = [[0, 0]];
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const d of DIRS) {
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (seen.has(cellKey(nx, ny))) continue;
      options.push(d);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const d = randPick(rng, options);
    const nx = x + d.dx;
    const ny = y + d.dy;
    cells[y][x][d.key] = false;
    cells[ny][nx][d.opp] = false;
    seen.add(cellKey(nx, ny));
    stack.push([nx, ny]);
  }
  return cells;
}

/** All open neighbours of a cell: [x, y] pairs you can walk to from here. */
export function neighbours(maze, x, y) {
  const out = [];
  const cell = maze.cells[y][x];
  for (const d of DIRS) {
    if (cell[d.key]) continue;
    const nx = x + d.dx;
    const ny = y + d.dy;
    if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
    out.push([nx, ny]);
  }
  return out;
}

/**
 * Breadth-first search from `from` to `to`. `blocked` is a Set of edge keys that count as
 * shut (locked doors not yet opened). Returns the list of cells from `from` to `to`
 * inclusive, or null when no route exists.
 */
export function findPath(maze, from, to, blocked) {
  const start = cellKey(from[0], from[1]);
  const goal = cellKey(to[0], to[1]);
  const prev = new Map([[start, null]]);
  const queue = [from];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    if (cellKey(x, y) === goal) {
      const path = [];
      let cur = goal;
      while (cur !== null) {
        const [cx, cy] = cur.split(',').map(Number);
        path.unshift([cx, cy]);
        cur = prev.get(cur);
      }
      return path;
    }
    for (const [nx, ny] of neighbours(maze, x, y)) {
      const key = cellKey(nx, ny);
      if (prev.has(key)) continue;
      if (blocked && blocked.has(edgeKey(x, y, nx, ny))) continue;
      prev.set(key, cellKey(x, y));
      queue.push([nx, ny]);
    }
  }
  return null;
}

/** Dead-end cells (exactly one open side), excluding `exclude` keys. */
function deadEnds(maze, exclude) {
  const out = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (exclude.has(cellKey(x, y))) continue;
      if (neighbours(maze, x, y).length === 1) out.push([x, y]);
    }
  }
  return out;
}

/** Cells reachable from `from` without crossing an edge in `blocked`. */
function reachableCells(maze, from, blocked) {
  const seen = new Set([cellKey(from[0], from[1])]);
  const queue = [from];
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    for (const [nx, ny] of neighbours(maze, x, y)) {
      const key = cellKey(nx, ny);
      if (seen.has(key)) continue;
      if (blocked && blocked.has(edgeKey(x, y, nx, ny))) continue;
      seen.add(key);
      queue.push([nx, ny]);
    }
  }
  return seen;
}

/**
 * Build one level's maze. `level` is 1-based; `seed` fixes every choice, so the same
 * (level, seed) always builds the same maze. Returns the maze plus its placed items:
 * shards to collect, keys and the doors they open, ember traps, and the solution route.
 */
export function generateLevel(level, seed, opts) {
  const [cols, rows] = opts.sizes[level - 1];
  const rng = opts.rng(seed * 7919 + level * 104729);
  const cells = carve(cols, rows, rng);
  const maze = { cols, rows, cells, start: [0, 0], exit: [cols - 1, rows - 1] };
  const solution = findPath(maze, maze.start, maze.exit, null);

  // Locked doors sit on the solution route, so the key is never optional decoration:
  // you must detour for it. Each door takes the edge about two thirds along the route.
  const doors = new Map();
  const keys = [];
  const doorCount = Math.min(opts.doors[level - 1], 3);
  const taken = new Set([cellKey(0, 0), cellKey(cols - 1, rows - 1)]);
  const ends = shuffled(rng, deadEnds(maze, taken));
  for (let i = 0; i < doorCount; i += 1) {
    const at = Math.floor((solution.length * (2 + i)) / (doorCount + 3));
    const [ax, ay] = solution[Math.min(at, solution.length - 2)];
    const [bx, by] = solution[Math.min(at + 1, solution.length - 1)];
    const key = edgeKey(ax, ay, bx, by);
    if (doors.has(key)) continue;
    const colour = ['violet', 'amber', 'teal'][i % 3];
    doors.set(key, { colour, open: false });
    doors.set(edgeKey(bx, by, ax, ay), { colour, open: false });
    // The key hides in a dead end reached before the door, never past it: only
    // dead ends reachable from the start without crossing a locked door qualify.
    // (A dead end past the door would make the level unwinnable.)
    const reachable = reachableCells(maze, maze.start, new Set(doors.keys()));
    const candidates = shuffled(
      rng,
      ends.filter(([x, y]) => reachable.has(cellKey(x, y)) && !taken.has(cellKey(x, y))),
    );
    let keyCell = candidates.pop();
    if (keyCell === undefined) {
      const spare = [...reachable]
        .map((k) => k.split(',').map(Number))
        .filter(([x, y]) => !taken.has(cellKey(x, y))
          && !(x === maze.exit[0] && y === maze.exit[1])
          && !(x === 0 && y === 0));
      keyCell = spare.length > 0 ? randPick(rng, spare) : [0, 1];
    }
    keys.push({ cell: keyCell, colour, taken: false });
    taken.add(cellKey(keyCell[0], keyCell[1]));
  }

  // Shards hide off the beaten track: dead ends first, then quiet side cells.
  const shards = [];
  const shardCells = ends.slice();
  const allCells = [];
  for (let y = 0; y < rows; y += 1) {
    for (let x = 0; x < cols; x += 1) {
      if (!taken.has(cellKey(x, y))) allCells.push([x, y]);
    }
  }
  const pool = shuffled(rng, shardCells.concat(shuffled(rng, allCells)));
  const shardCount = opts.shards[level - 1];
  for (let i = 0; i < shardCount && pool.length > 0; i += 1) {
    const cell = pool.shift();
    shards.push({ cell, taken: false });
    taken.add(cellKey(cell[0], cell[1]));
  }

  // Ember traps sit on cells off the solution route where a wrong turn stings.
  const traps = [];
  const onSolution = new Set(solution.map(([x, y]) => cellKey(x, y)));
  const trapPool = shuffled(
    rng,
    allCells.filter(([x, y]) => !onSolution.has(cellKey(x, y))),
  );
  const trapCount = opts.traps[level - 1];
  for (let i = 0; i < trapCount && trapPool.length > 0; i += 1) {
    const cell = trapPool.shift();
    traps.push({ cell, armed: true });
  }
  // One trap on the route itself at higher levels: the fast line is not free.
  if (level >= 3 && solution.length > 8) {
    const mid = solution[randInt(rng, 4, solution.length - 5)];
    if (!traps.some((t) => t.cell[0] === mid[0] && t.cell[1] === mid[1])) {
      traps.push({ cell: mid, armed: true });
    }
  }

  return { ...maze, solution, doors, keys, shards, traps };
}
