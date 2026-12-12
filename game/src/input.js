// Keyboard and mouse input. Keys queue a walking direction; a mouse click on the maze
// plots a route there (breadth-first, through open doors only) and the wisp walks it.
// Clicks on the drawn buttons act as buttons. Everything is expressed in the game's
// fixed 1280x720 logical coordinates, so the canvas can be any size on screen.
import { findPath } from './maze.js';

const KEY_DIRS = {
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  KeyW: [0, -1],
  KeyS: [0, 1],
  KeyA: [-1, 0],
  KeyD: [1, 0],
};

/** Logical point of a pointer event over the canvas. */
function logicalPoint(canvas, event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * 1280,
    y: ((event.clientY - rect.top) / rect.height) * 720,
  };
}

export function attachInput(canvas, game, buttons) {
  const keys = new Set();

  function pressDirection(dir) {
    game.queueDirection(dir);
  }

  window.addEventListener('keydown', (event) => {
    if (event.repeat && KEY_DIRS[event.code]) {
      event.preventDefault();
      return;
    }
    if (KEY_DIRS[event.code]) {
      event.preventDefault();
      keys.add(event.code);
      pressDirection(KEY_DIRS[event.code]);
      return;
    }
    if (event.code === 'Enter' || event.code === 'Space') {
      event.preventDefault();
      game.confirm();
    } else if (event.code === 'KeyM') {
      game.toggleMute();
    } else if (event.code === 'KeyR') {
      game.restartLevel();
    } else if (event.code === 'Escape') {
      game.toTitle();
    }
  });
  window.addEventListener('keyup', (event) => {
    keys.delete(event.code);
  });

  canvas.addEventListener('pointerdown', (event) => {
    const point = logicalPoint(canvas, event);
    for (const button of buttons.list()) {
      if (typeof button.visible === 'function' && !button.visible(game)) continue;
      if (point.x >= button.x && point.x <= button.x + button.w
        && point.y >= button.y && point.y <= button.y + button.h) {
        button.onClick(game);
        return;
      }
    }
    if (game.screen !== 'play') {
      game.confirm();
      return;
    }
    // Click-to-move: plot a route to the clicked cell and walk it.
    const cell = game.cellAtPoint(point.x, point.y);
    if (cell === null) return;
    const blocked = game.closedDoorEdges();
    const path = findPath(game.maze, game.playerCell(), cell, blocked);
    if (path !== null && path.length > 1) game.walkPath(path.slice(1));
  });

  return {
    /** The direction currently held, for smooth held-key walking. */
    heldDirection() {
      for (const code of ['ArrowUp', 'KeyW', 'ArrowDown', 'KeyS', 'ArrowLeft', 'KeyA', 'ArrowRight', 'KeyD']) {
        if (keys.has(code)) return KEY_DIRS[code];
      }
      return null;
    },
  };
}
