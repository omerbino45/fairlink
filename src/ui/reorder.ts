import { find, findAll, on } from '../lib/html';
import { travel } from './motion';

/**
 * Lets the user drag the [data-grip] handle of a [data-item] card to change its place, or use the up and down arrow keys
 * on the handle. Calls `done` with the old positions in their new order; `done` draws the list again and returns it.
 */
export function mountReorder(list: HTMLElement, done: (order: number[], focus: number | null) => HTMLElement): void {
  /** `grab` is how far below the top of the card the finger holds it, in the card's own coordinates. */
  let drag: { item: HTMLElement; id: number; grab: number; shift: number } | null = null;
  const order = () => findAll(list, '[data-item]').map((el) => Number(el.dataset.item));
  const pageY = (e: PointerEvent) => e.clientY + scrollY;
  const middle = (el: HTMLElement) => el.offsetTop + el.offsetHeight / 2; // offsetTop ignores the movement on screen

  on(list, 'pointerdown', '[data-grip]', (grip, e) => {
    if (drag || e.button) return;
    const item = grip.closest<HTMLElement>('[data-item]')!;
    drag = { item, id: e.pointerId, grab: pageY(e) - item.offsetTop, shift: 0 };
    item.classList.add('is-dragging');
    grip.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  list.addEventListener('pointermove', (e) => {
    if (e.pointerId !== drag?.id) return;
    const { item } = drag;
    const top = pageY(e) - drag.grab;
    for (;;) {
      const prev = item.previousElementSibling as HTMLElement | null;
      const next = item.nextElementSibling as HTMLElement | null;
      const other = prev && top < middle(prev) ? prev : next && top + item.offsetHeight > middle(next) ? next : null;
      if (!other) break;
      // The neighbour is the one that moves in the page: moving the card itself would lose the finger
      const seen = other.getBoundingClientRect().top;
      other.getAnimations().forEach((a) => a.cancel());
      item[other === prev ? 'after' : 'before'](other);
      travel(other, 0, seen - other.getBoundingClientRect().top);
    }
    drag.shift = top - item.offsetTop;
    item.style.transform = `translateY(${drag.shift}px)`;
  });
  const drop = (e: PointerEvent) => {
    if (e.pointerId !== drag?.id) return;
    const { item, shift } = drag;
    drag = null;
    item.classList.remove('is-dragging');
    item.style.transform = '';
    const now = order();
    const at = now.indexOf(Number(item.dataset.item));
    const shown = now.some((v, i) => v !== i) ? done(now, null) : list;
    travel(find(shown, `[data-item="${at}"]`), 0, shift);
  };
  list.addEventListener('pointerup', drop);
  list.addEventListener('pointercancel', drop);
  on(list, 'keydown', '[data-grip]', (grip, e) => {
    const step = e.key === 'ArrowUp' ? -1 : e.key === 'ArrowDown' ? 1 : 0;
    if (!step) return;
    e.preventDefault();
    const now = order();
    const from = Number(grip.closest<HTMLElement>('[data-item]')!.dataset.item);
    const to = from + step;
    if (to < 0 || to >= now.length) return;
    [now[from], now[to]] = [now[to]!, now[from]!];
    done(now, to);
  });
}
