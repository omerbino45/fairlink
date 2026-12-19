/**
 * The keyboard of a phone covers the bottom of the page instead of making it shorter, and an iPhone then pushes the whole page up.
 * This fits a screen that is as tall as the phone into the part that is still seen. Returns how to stop.
 */
export function fitAboveKeyboard(stage: HTMLElement): () => void {
  const seen = window.visualViewport;
  if (!seen) return () => {};
  const fit = () => {
    const open = Math.abs(seen.scale - 1) < 0.01 && innerHeight - seen.height > 100; // less than that is only the browser's own bars
    stage.style.height = open ? `${seen.height}px` : '';
    stage.style.transform = open && seen.pageTop > 0 ? `translateY(${seen.pageTop}px)` : '';
  };
  const stop = new AbortController();
  seen.addEventListener('resize', fit, { signal: stop.signal });
  seen.addEventListener('scroll', fit, { signal: stop.signal });
  return () => stop.abort();
}
