import {useRef} from 'react';

export function useRestoreFocusOnEscape() {
  const closedWithEscape = useRef(false);

  return {
    onEscapeKeyDown() {
      closedWithEscape.current = true;
    },
    onCloseAutoFocus(event: Event) {
      // Let Radix restore the trigger only on Escape; commands and outside clicks keep their focus.
      if (!closedWithEscape.current) event.preventDefault();
      closedWithEscape.current = false;
    },
  };
}
