// Synthesised sound effects: every sound is a small WebAudio oscillator phrase, so the
// game ships no audio files and makes no network request. Silent until the first user
// gesture creates the AudioContext (browsers require that); muted state persists per visit.

const MUTE_KEY = 'lumen-labyrinth.muted';

export function createAudio() {
  let context = null;
  let muted = false;
  try {
    muted = window.localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    muted = false;
  }

  function ensure() {
    if (context !== null) return context;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return null;
      context = new Ctor();
    } catch {
      context = null;
    }
    return context;
  }

  /** One short tone: frequency slide from `from` to `to` over `seconds`. */
  function tone(from, to, seconds, type, gainValue, delay) {
    if (muted) return;
    const ctx = ensure();
    if (ctx === null) return;
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    const t0 = ctx.currentTime + (delay || 0);
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(Math.max(to, 1), t0 + seconds);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(gainValue || 0.08, t0 + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.02);
  }

  return {
    get muted() {
      return muted;
    },
    toggleMuted() {
      muted = !muted;
      try {
        window.localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        // Storage unavailable: the toggle still works for this visit.
      }
      return muted;
    },
    /** Wisp takes a step: a soft tick, quiet enough to stay out of the way. */
    step() {
      tone(220, 180, 0.05, 'triangle', 0.02);
    },
    /** Lumen shard collected: a bright rising chirp. */
    shard() {
      tone(880, 1320, 0.12, 'sine', 0.09);
      tone(1320, 1760, 0.1, 'sine', 0.06, 0.07);
    },
    /** Key picked up: a warm two-note chime. */
    key() {
      tone(523, 523, 0.09, 'triangle', 0.09);
      tone(784, 784, 0.14, 'triangle', 0.09, 0.09);
    },
    /** A locked door swings open: a low unlocking thunk. */
    door() {
      tone(160, 90, 0.18, 'sawtooth', 0.05);
      tone(320, 480, 0.12, 'triangle', 0.06, 0.1);
    },
    /** Ember trap: a harsh buzz that says the wrong turn cost you. */
    trap() {
      tone(140, 70, 0.25, 'sawtooth', 0.1);
    },
    /** Level finished: a small ascending arpeggio. */
    win() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, f, 0.16, 'triangle', 0.09, i * 0.09));
    },
    /** The whole run finished: a longer fanfare. */
    fanfare() {
      [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, f, 0.2, 'triangle', 0.09, i * 0.1));
    },
  };
}
