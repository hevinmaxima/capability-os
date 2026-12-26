import { useEffect, useRef, type RefObject } from 'react';

interface Layer {
  element: HTMLElement;
  close: () => void;
}

const layers: Layer[] = [];

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary';

// One shared listener, so Escape closes only the topmost layer and Tab stays inside it.
function onKeyDown(event: KeyboardEvent) {
  const top = layers[layers.length - 1];
  if (!top) return;
  if (event.key === 'Escape') {
    event.preventDefault();
    top.close();
  } else if (event.key === 'Tab') {
    const focusable = [...top.element.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent);
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (!first || !last) return;
    const active = document.activeElement;
    const outside = !top.element.contains(active);
    if (event.shiftKey ? active === first || active === top.element || outside : active === last || outside) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  }
}

/** Escape-to-close, focus containment and focus restore for the drawer, dialogs and popovers. */
export function useOverlay(ref: RefObject<HTMLElement>, onClose: () => void) {
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const previous = document.activeElement as HTMLElement | null;
    const layer: Layer = { element, close: () => close.current() };
    if (layers.length === 0) document.addEventListener('keydown', onKeyDown);
    layers.push(layer);
    (element.querySelector<HTMLElement>('[data-autofocus]') ?? element).focus({ preventScroll: true });
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      if (layers.length === 0) document.removeEventListener('keydown', onKeyDown);
      previous?.focus({ preventScroll: true });
    };
  }, [ref]);
}
