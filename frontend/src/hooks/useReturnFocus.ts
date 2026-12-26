import { useRef } from 'react';

/** A menu entry is gone once its dialog opens, so the button of that menu takes its place. */
function opener(element: Element | null) {
  const menu = element?.closest('[role=menu]');
  return menu ? document.getElementById(menu.getAttribute('aria-labelledby') ?? '') : element;
}

/**
 * Our dialogs are opened by state and not by a Radix trigger, so Radix does not know where
 * to put the focus when they close. This remembers it, for people who use a keyboard.
 */
export function useReturnFocus() {
  const from = useRef<Element | null>(null);
  return {
    onOpenAutoFocus: () => {
      from.current = opener(document.activeElement);
    },
    onCloseAutoFocus: (event: Event) => {
      if (from.current instanceof HTMLElement && from.current.isConnected) {
        event.preventDefault();
        from.current.focus();
      }
    },
  };
}
