// Bootstrap: build the game, stage a screenshot scene when ?shot= is given, and run
// the fixed-step loop. The canvas keeps a fixed 1280x720 logical size and scales to
// the window with CSS, so a screenshot at any window size shows the same frame.
import { FIELD, STEP } from './config.js';
import { createAudio } from './audio.js';
import { createGame } from './game.js';
import { attachInput } from './input.js';
import { draw, screenButtons } from './render.js';
import { stageShot } from './shots.js';

const canvas = document.getElementById('game');
canvas.width = FIELD.width;
canvas.height = FIELD.height;
const ctx = canvas.getContext('2d');

const params = new URLSearchParams(window.location.search);
const seed = Number(params.get('seed') || '7') || 7;
const shot = params.get('shot') || '';

const audio = createAudio();
const game = createGame(seed, audio);
// Exposed for play-testing from the console: window.__game.screen, .time, .playerCell().
window.__game = game;

if (shot !== '') stageShot(shot, game);
else game.toTitle();

const input = attachInput(canvas, game, { list: () => screenButtons(game) });

// Announce the state for screen readers; the canvas itself carries the visuals.
const status = document.getElementById('status');
function announce() {
  if (status === null) return;
  if (game.screen === 'play') {
    status.textContent = `Level ${game.level}. Time ${game.time.toFixed(1)} seconds. ${game.moves} moves.`;
  } else if (game.screen === 'title') {
    status.textContent = 'Lumen Labyrinth. Press Enter or click to start the run.';
  }
}
window.setInterval(announce, 1000);

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.25, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= STEP) {
    game.update(STEP, input.heldDirection());
    acc -= STEP;
  }
  draw(ctx, game);
  window.requestAnimationFrame(frame);
}
window.requestAnimationFrame(frame);
