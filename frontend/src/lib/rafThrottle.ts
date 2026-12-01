export interface RafThrottled<Args extends unknown[]> {
  (...args: Args): void;
  cancel: () => void;
}

/** Limits a high-frequency callback (map move, mouse move) to one call per animation frame. */
export function rafThrottle<Args extends unknown[]>(callback: (...args: Args) => void): RafThrottled<Args> {
  let frame: number | null = null;
  let latestArgs: Args | null = null;

  const throttled = (...args: Args) => {
    latestArgs = args;
    if (frame !== null) return;

    frame = requestAnimationFrame(() => {
      frame = null;
      if (latestArgs) callback(...latestArgs);
    });
  };

  throttled.cancel = () => {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
  };

  return throttled;
}
