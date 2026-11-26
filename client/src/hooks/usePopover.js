import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

const GAP = 6;
const MARGIN = 12;

// Anchors a floating panel (dropdown list, filter menu) to a trigger. The panel is position: fixed so a
// scrolling card or dialog never clips it; it opens below the trigger and flips above when there is
// no room. Clicking outside, scrolling the page far away or resizing keeps it attached or closes it.
export function usePopover({ minWidth = 0, matchWidth = true, maxHeight = 320 } = {}) {
  const triggerRef = useRef(null);
  const panelRef = useRef(null);
  const [open, setOpen] = useState(false);
  const [style, setStyle] = useState(null);

  const place = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom - MARGIN;
    const above = rect.top - MARGIN;
    const flip = below < Math.min(maxHeight, 200) && above > below;
    const width = Math.max(matchWidth ? rect.width : 0, minWidth);
    const left = Math.max(MARGIN, Math.min(rect.left, window.innerWidth - width - MARGIN));
    setStyle({
      position: 'fixed', left, minWidth: width, maxWidth: `calc(100vw - ${MARGIN * 2}px)`,
      maxHeight: Math.max(160, Math.min(maxHeight, (flip ? above : below) - GAP)),
      ...(flip ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
    });
  }, [matchWidth, minWidth, maxHeight]);

  useLayoutEffect(() => { if (open) place(); }, [open, place]);

  useEffect(() => {
    if (!open) return undefined;
    const onPointer = (event) => {
      if (triggerRef.current?.contains(event.target) || panelRef.current?.contains(event.target)) return;
      setOpen(false);
    };
    window.addEventListener('pointerdown', onPointer, true);
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('pointerdown', onPointer, true);
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [open, place]);

  return { open, setOpen, triggerRef, panelRef, style };
}
