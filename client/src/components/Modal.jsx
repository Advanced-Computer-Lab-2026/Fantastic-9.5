import { useEffect, useId, useRef } from 'react';
import './Modal.css';

// Shared dialog for short forms (the same <dialog> pattern as ConfirmDialog): focus is trapped,
// Escape and a backdrop click close it, and the close button has an accessible name.
export function Modal({ open, title, onClose, children, busy = false, size = '' }) {
  const ref = useRef(null);
  const titleId = useId();

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => { if (!busy) onClose(); };

  return (
    <dialog ref={ref} className={`app-modal${size === 'wide' ? ' app-modal-wide' : ''}`} aria-labelledby={titleId}
      onCancel={(event) => { event.preventDefault(); close(); }}
      onClick={(event) => { if (event.target === ref.current) close(); }}>
      {open && <>
        <header className="app-modal-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="app-modal-close" aria-label={`Close ${title.toLowerCase()}`} title="Close"
            disabled={busy} onClick={close}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"
              strokeLinecap="round" aria-hidden="true" focusable="false"><path d="M18 6 6 18M6 6l12 12" /></svg>
          </button>
        </header>
        <div className="app-modal-body">{children}</div>
      </>}
    </dialog>
  );
}
