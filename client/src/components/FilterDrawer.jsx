import { useEffect, useRef } from 'react';
import './FilterDrawer.css';

// "All filters" panel: every filter, with Clear all and a "Show N results" button that closes it.
// A native <dialog>, so focus is trapped and Escape closes it; it slides in from the right on
// desktop and up from the bottom on phones. Filters apply live behind it.
export function FilterDrawer({ open, onClose, onClear, resultLabel, activeCount, children }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return (
    <dialog ref={ref} className="filter-drawer" aria-labelledby="filter-drawer-title"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onClick={(event) => { if (event.target === ref.current) onClose(); }}>
      <div className="filter-drawer-head">
        <h3 id="filter-drawer-title">All filters</h3>
        <button type="button" className="btn-ghost btn-sm" onClick={onClose} aria-label="Close filters">Close</button>
      </div>
      <div className="filter-drawer-body">{children}</div>
      <div className="filter-drawer-foot">
        <button type="button" className="btn-ghost" onClick={onClear} disabled={activeCount === 0}>Clear all</button>
        <button type="button" className="btn-primary" onClick={onClose}>{resultLabel}</button>
      </div>
    </dialog>
  );
}
