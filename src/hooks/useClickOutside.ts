import { useEffect, RefObject } from 'react';

/**
 * Closes any open popover, dropdown, or floating card when clicking outside
 * the referenced elements or pressing Escape.
 */
export function useClickOutside(
  refs: Array<RefObject<HTMLElement | null>>,
  isOpen: boolean,
  onClose: () => void
) {
  useEffect(() => {
    if (!isOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;

      const clickedInsideAny = refs.some(
        (ref) => ref.current && ref.current.contains(target)
      );

      if (!clickedInsideAny) {
        onClose();
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [refs, isOpen, onClose]);
}
