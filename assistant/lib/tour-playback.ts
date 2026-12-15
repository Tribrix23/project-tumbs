type Clock = { now: () => number; schedule: (callback: () => void, delay: number) => () => void };
const browserClock: Clock = {
  now: () => performance.now(),
  schedule: (callback, delay) => { const timer = setTimeout(callback, delay); return () => clearTimeout(timer); },
};

// Audio end, the text timer and a manual Next can race. Each displayed visit
// owns one advancement; callbacks from an older visit cannot advance a new one.
export function createTourAdvance() {
  let claimed = false;
  return {
    claim(isCurrent: boolean) {
      if (claimed || !isCurrent) return false;
      claimed = true;
      return true;
    },
    done: () => claimed,
  };
}

// Explicit controls own playback. Hover and focus never stop this clock.
export function createTourPlayback(duration: number, onTick: (remaining: number) => void, onComplete: () => void, clock: Clock = browserClock) {
  let remaining = Math.max(0, duration);
  let last = 0;
  let running = false;
  let disposed = false;
  let cancel: (() => void) | undefined;
  const consume = () => {
    const now = clock.now();
    remaining = Math.max(0, remaining - Math.max(0, now - last));
    last = now;
  };
  const tick = () => {
    if (!running || disposed) return;
    consume(); onTick(remaining);
    if (!remaining) { running = false; disposed = true; onComplete(); }
    else cancel = clock.schedule(tick, Math.min(100, remaining));
  };
  return {
    start() {
      if (running || disposed) return;
      running = true; last = clock.now();
      cancel = clock.schedule(tick, Math.min(100, remaining));
    },
    pause() {
      if (!running || disposed) return;
      consume(); running = false; cancel?.(); onTick(remaining);
    },
    stop() { disposed = true; running = false; cancel?.(); },
  };
}
