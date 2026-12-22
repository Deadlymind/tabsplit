/** What a click is for: the button or link under the pointer, or the field that a label belongs to. */
const controlOf = (target: EventTarget | null): Element | null => {
  const found = target instanceof Element ? target.closest("a, button, input, label, select, summary, textarea") : null;
  return found instanceof HTMLLabelElement ? (found.control ?? found) : found;
};

/**
 * Lets the second click of a double click do no harm. By then the page may have changed under the pointer: the next row
 * has moved up, a window has opened or closed. That click was meant for nobody. Buttons that switch something back and
 * forth, or do the same again, say so with `data-once`.
 */
export function steadyClicks(): () => void {
  let last: Element | null = null;
  const onClick = (event: MouseEvent) => {
    const control = controlOf(event.target);
    if (event.detail > 1 && control && (control !== last || control.hasAttribute("data-once"))) {
      event.preventDefault();
      event.stopImmediatePropagation();
      return;
    }
    last = control;
  };
  window.addEventListener("click", onClick, true);
  return () => window.removeEventListener("click", onClick, true);
}
