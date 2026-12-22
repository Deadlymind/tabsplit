"use client";

import { type PointerEvent as ReactPointerEvent, type RefObject, useCallback, useEffect, useRef, useState } from "react";

export type Drag = { dishId: string; over: string | null };

/** Pixels a pointer may wander before a press becomes a drag. */
const SLACK = 5;

const plateUnder = (x: number, y: number): string | null => {
  for (const element of document.elementsFromPoint(x, y)) {
    const id = element.closest<HTMLElement>("[data-plate]")?.dataset.plate;
    if (id) return id;
  }
  return null;
};

/**
 * Carries a dish from the bill to a plate. A mouse takes hold of the whole line. A finger does so only on the coloured
 * dot, because everywhere else it scrolls the page.
 */
export function useDrag(onDrop: (dishId: string, personId: string) => void): {
  drag: Drag | null;
  /** The copy of the dish that follows the pointer. */
  carried: RefObject<HTMLDivElement | null>;
  grab: (event: ReactPointerEvent, dishId: string) => void;
  /** True right after a drag, when the browser still reports a click on the line where it began. */
  wasDragged: () => boolean;
} {
  const [drag, setDrag] = useState<Drag | null>(null);
  const carried = useRef<HTMLDivElement>(null);
  const drop = useRef(onDrop);
  const stop = useRef<(() => void) | null>(null);
  const ended = useRef(0);
  useEffect(() => {
    drop.current = onDrop;
  });
  useEffect(() => () => stop.current?.(), []);

  const grab = useCallback((event: ReactPointerEvent, dishId: string) => {
    if (event.button !== 0 || !event.isPrimary) return;
    if (event.pointerType !== "mouse" && !(event.target as Element).closest("[data-grip]")) return;
    stop.current?.();
    const [fromX, fromY] = [event.clientX, event.clientY];
    const pointer = event.pointerId;
    let moving = false;
    let over: string | null = null;
    const place = (x: number, y: number) => {
      if (carried.current) carried.current.style.transform = `translate(${x}px, ${y}px)`;
    };
    const move = (now: PointerEvent) => {
      if (now.pointerId !== pointer) return;
      const [x, y] = [now.clientX, now.clientY];
      if (!moving) {
        if (Math.hypot(x - fromX, y - fromY) < SLACK) return;
        moving = true;
        getSelection()?.removeAllRanges();
        setDrag({ dishId, over: null });
        // The copy is on the page with the next picture.
        requestAnimationFrame(() => place(x, y));
      }
      now.preventDefault();
      place(x, y);
      const next = plateUnder(x, y);
      if (next !== over) {
        over = next;
        setDrag({ dishId, over });
      }
    };
    const end = (dropped: boolean) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key, true);
      stop.current = null;
      if (!moving) return;
      ended.current = performance.now();
      setDrag(null);
      if (dropped && over) drop.current(dishId, over);
    };
    const up = (now: PointerEvent) => {
      if (now.pointerId === pointer) end(true);
    };
    const cancel = () => end(false);
    const key = (now: KeyboardEvent) => {
      if (now.key !== "Escape" || !moving) return;
      now.preventDefault();
      now.stopPropagation();
      end(false);
    };
    window.addEventListener("pointermove", move, { passive: false });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key, true);
    stop.current = () => end(false);
  }, []);

  const wasDragged = useCallback(() => performance.now() - ended.current < 60, []);
  return { drag, carried, grab, wasDragged };
}
