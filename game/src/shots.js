// The screenshot scenes behind ?shot=start|play|map|end. Each one plays the real rules
// forward from a fresh run for a fixed number of steps, steered by the game's own
// autopilot (walk the route to the exit, fetching a key first when a locked door blocks
// it), so every frame is what real play looks like and the same seed always gives the
// same frame. No state is faked: the autopilot only presses the game's own directions.
import { STEP } from './config.js';

/** Step the game forward `seconds` of play, steering with the autopilot. A null
 * direction while the wisp is still walking to its target cell is not a stall: the
 * walk finishes on its own, so only stop when nothing is in motion at all. */
function playForward(game, seconds) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    if (game.screen !== 'play') break;
    const dir = game.autopilotDirection();
    if (dir === null && game.target === null && game.pathQueue.length === 0) break;
    game.update(STEP, dir);
  }
}

/**
 * Set the game to the named scene and return the screen to show. Unknown names stage
 * the title. The play scene walks level 1 partway; the map scene walks level 3 longer,
 * so the minimap shows a maze half-filled; the end scene finishes level 1 outright.
 */
export function stageShot(name, game) {
  if (name === 'play') {
    game.startRun();
    // Eight seconds in: mid-maze, torch lit, shards already found — a run in
    // progress, not a finished level (the autopilot clears level 1 in ~17s).
    playForward(game, 8);
    return;
  }
  if (name === 'map') {
    game.startRun();
    game.startLevel(3);
    // Twenty seconds into the bigger level-3 maze: the minimap shows a maze
    // half-filled, the way the game actually looks mid-run.
    playForward(game, 20);
    return;
  }
  if (name === 'end') {
    game.startRun();
    playForward(game, 600);
    return;
  }
  // Title: a fresh level 1, fully explored behind the title panel, so the whole maze
  // reads through the dark even before the run starts.
  game.startLevel(1);
  game.screen = 'title';
  for (let y = 0; y < game.maze.rows; y += 1) {
    for (let x = 0; x < game.maze.cols; x += 1) {
      game.explored.add(`${x},${y}`);
    }
  }
}
