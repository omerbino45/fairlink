/** Motion that needs code. How it looks and how long it takes is decided in src/theme/ (motion.css and tokens.css). */
import { findAll } from '../lib/html';

const lessMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function timing(duration: string, easing: string): KeyframeAnimationOptions {
  const theme = getComputedStyle(document.documentElement);
  const time = theme.getPropertyValue(duration).trim();
  return { duration: parseFloat(time) * (time.endsWith('ms') ? 1 : 1000) || 0, easing: theme.getPropertyValue(easing).trim() || 'ease' };
}

/**
 * Takes an element off the page. It stops answering clicks and leaves the accessibility tree at once;
 * only the picture stays, for as long as the theme's [data-leaving] transition takes.
 */
export function leave(el: HTMLElement): void {
  if (el.inert) return;
  el.inert = true;
  el.dataset.leaving = '';
  const playing = el.getAnimations({ subtree: true }).filter((a) => a instanceof CSSTransition);
  void Promise.allSettled(playing.map((a) => a.finished)).then(() => el.remove());
}

/** Lets an element that is already in its new place travel there from where it was seen, `dx` and `dy` pixels away. */
export function travel(el: HTMLElement, dx: number, dy: number): void {
  if (lessMotion() || Math.hypot(dx, dy) < 1) return;
  el.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], timing('--dur-quick', '--ease-out'));
}

/** Call before a screen is drawn again; the returned function eases every [data-state] chip whose words changed into its new colour. */
export function followStates(root: HTMLElement): () => void {
  const look = (el: HTMLElement) => {
    const { backgroundColor, color } = getComputedStyle(el);
    return { backgroundColor, color };
  };
  const before = new Map(findAll(root, '[data-state]').map((el) => [el.dataset.state, { text: el.textContent, look: look(el) }]));
  return () => {
    for (const el of findAll(root, '[data-state]')) {
      const was = before.get(el.dataset.state);
      if (was && was.text !== el.textContent) el.animate([was.look, look(el)], timing('--dur-medium', '--ease-out'));
    }
  };
}

export const showInMiddle = (el: Element | null): void => el?.scrollIntoView({ block: 'center', behavior: lessMotion() ? 'auto' : 'smooth' });
