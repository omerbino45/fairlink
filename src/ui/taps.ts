/**
 * People tap twice. When the first tap opened another screen or panel, the second one would press whatever happens to be
 * under the finger there: publish the fair right after "המשך", or mark a stall as paid right after approving it.
 * So a second tap on the same spot counts only when it meets the same screen or panel as the first.
 */
const SOON = 500; // ms between the two taps of one double tap
const NEAR = 30; // px

export interface Tap {
  time: number;
  x: number;
  y: number;
  /** The screen or the panel that was under the finger. */
  layer: unknown;
}
export const isStrayTap = (first: Tap | null, second: Tap): boolean =>
  !!first && first.layer !== second.layer && second.time - first.time < SOON && Math.hypot(second.x - first.x, second.y - first.y) < NEAR;

/** Every screen is a new child of `root`, and every panel is a child of the page body. */
export function ignoreStrayTaps(root: HTMLElement): void {
  let last: Tap | null = null;
  addEventListener(
    'click',
    (e) => {
      if (!e.detail || !(e.target instanceof Element)) return; // 0 = the keyboard, or a click made by code
      let layer = e.target;
      while (layer.parentElement && layer.parentElement !== root && layer.parentElement !== document.body) layer = layer.parentElement;
      const tap: Tap = { time: e.timeStamp, x: e.clientX, y: e.clientY, layer };
      if (isStrayTap(last, tap)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        return; // a third tap is measured from the first one too
      }
      last = tap;
    },
    { capture: true },
  );
}

let held = false;
let waiting: (() => void)[] = [];
if (typeof document !== 'undefined') {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const release = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      held = false;
      waiting.splice(0).forEach((go) => go());
    }, 60); // the click itself comes a moment after the finger lifts
  };
  addEventListener('pointerdown', () => (clearTimeout(timer), (held = true)), { capture: true });
  addEventListener('pointerup', release, { capture: true });
  addEventListener('pointercancel', release, { capture: true });
}
/**
 * Waits until no finger is on the screen. A tap is lost when its button is replaced before the finger lifts, so news
 * from the other side is drawn only afterwards. Never waits for long, in case the lifting went unnoticed.
 */
export const fingerUp = (): Promise<void> =>
  held ? Promise.race([new Promise<void>((go) => waiting.push(go)), new Promise<void>((go) => setTimeout(go, 3000))]) : Promise.resolve();
