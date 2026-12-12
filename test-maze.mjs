// Node smoke test for the maze + game rules (no DOM): generation validity, item
// placement, autopilot finishing levels, and determinism. Run: node test-maze.mjs
import { generateLevel, findPath } from './game/src/maze.js';
import { mulberry32 } from './game/src/random.js';
import { createGame } from './game/src/game.js';
import { RUN, STEP } from './game/src/config.js';

const stubAudio = {
  muted: false,
  toggleMuted() {},
  step() {},
  shard() {},
  key() {},
  door() {},
  trap() {},
  win() {},
  fanfare() {},
};
globalThis.window = { localStorage: { getItem: () => null, setItem: () => {} } };

let failures = 0;
function check(name, ok, extra) {
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${extra !== undefined ? ` — ${extra}` : ''}`);
  if (!ok) failures += 1;
}

for (let level = 1; level <= 5; level += 1) {
  const maze = generateLevel(level, 7, {
    sizes: RUN.sizes, shards: RUN.shards, doors: RUN.doors, traps: RUN.traps, rng: mulberry32,
  });
  const solution = findPath(maze, maze.start, maze.exit, null);
  check(`L${level} solution exists`, solution !== null && solution.length > 5, `len=${solution?.length}`);
  // Every cell reachable from start (perfect maze).
  const reached = new Set();
  const q = [[0, 0]];
  reached.add('0,0');
  while (q.length) {
    const [x, y] = q.shift();
    for (const d of [{ dx: 0, dy: -1, k: 'n' }, { dx: 1, dy: 0, k: 'e' }, { dx: 0, dy: 1, k: 's' }, { dx: -1, dy: 0, k: 'w' }]) {
      if (maze.cells[y][x][d.k]) continue;
      const nx = x + d.dx;
      const ny = y + d.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      if (reached.has(`${nx},${ny}`)) continue;
      reached.add(`${nx},${ny}`);
      q.push([nx, ny]);
    }
  }
  check(`L${level} all cells reachable`, reached.size === maze.cols * maze.rows, `${reached.size}/${maze.cols * maze.rows}`);
  check(`L${level} shards=${maze.shards.length} doors=${maze.doors.size / 2} traps=${maze.traps.length}`,
    maze.shards.length === RUN.shards[level - 1] && maze.doors.size / 2 === Math.min(RUN.doors[level - 1], 3));
  // Each door's key is reachable without crossing its own door.
  const blocked = new Set([...maze.doors.keys()]);
  for (const key of maze.keys) {
    const toKey = findPath(maze, maze.start, key.cell, blocked);
    check(`L${level} key ${key.colour} reachable pre-door`, toKey !== null, `len=${toKey?.length}`);
  }
}

// Determinism: same (level, seed) twice gives the same maze bytes.
const a = JSON.stringify(generateLevel(2, 7, { sizes: RUN.sizes, shards: RUN.shards, doors: RUN.doors, traps: RUN.traps, rng: mulberry32 }, undefined));
const b = JSON.stringify(generateLevel(2, 7, { sizes: RUN.sizes, shards: RUN.shards, doors: RUN.doors, traps: RUN.traps, rng: mulberry32 }, undefined));
check('determinism L2 seed 7', a === b);

// Autopilot plays level 1 to the exit.
const game = createGame(7, stubAudio);
game.startRun();
let steps = 0;
while (game.screen === 'play' && steps < 60 / STEP * 600) {
  const dir = game.autopilotDirection();
  if (dir === null && game.target === null && game.pathQueue.length === 0) break;
  game.update(STEP, dir);
  steps += 1;
}
check('autopilot finishes level 1', game.screen === 'level', `screen=${game.screen} time=${game.time.toFixed(1)} moves=${game.moves} shards=${game.shardsGot}`);
console.log(`level stats: ${JSON.stringify(game.levelStats)}`);

// Autopilot through all 5 levels (long but bounded).
const game2 = createGame(7, stubAudio);
game2.startRun();
steps = 0;
while (game2.screen !== 'run' && steps < 60 * 60 * 20) {
  if (game2.screen === 'level') { game2.confirm(); continue; }
  const dir = game2.autopilotDirection();
  if (dir === null && game2.target === null && game2.pathQueue.length === 0) break;
  game2.update(STEP, dir);
  steps += 1;
}
check('autopilot finishes the whole run', game2.screen === 'run', `screen=${game2.screen} runTime=${game2.runTime?.toFixed(1)} steps=${steps}`);
console.log(`run stats: ${JSON.stringify(game2.runStats)}`);

if (failures > 0) {
  console.error(`${failures} FAILURES`);
  process.exitCode = 1;
} else {
  console.log('ALL PASS');
}
