import { useEffect, useRef } from 'react';
import './ConfirmDialog.css';

// Short, focused confirmation (guidelines: modal only for short tasks). Built on <dialog>, so
// focus is trapped and Escape / backdrop click cancel. Focus starts on the safe "Keep" button.
// `options` is { title, message, confirmLabel, cancelLabel, destructive } or null when closed.
export function ConfirmDialog({ options, onResult }) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (options && !dialog.open) dialog.showModal();
    if (!options && dialog.open) dialog.close();
  }, [options]);

  return (
    <dialog ref={ref} className="confirm-dialog" aria-labelledby="confirm-title" aria-describedby="confirm-message"
      onCancel={(event) => { event.preventDefault(); onResult(false); }}
      onClick={(event) => { if (event.target === ref.current) onResult(false); }}>
      {options && (
        <form onSubmit={(event) => { event.preventDefault(); onResult(true); }}>
          <h3 id="confirm-title">{options.title}</h3>
          <p id="confirm-message">{options.message}</p>
          <div className="confirm-actions">
            <button type="button" className="btn-ghost" autoFocus onClick={() => onResult(false)}>
              {options.cancelLabel ?? 'Keep it'}
            </button>
            <button type="submit" className={options.destructive ? 'btn-danger-solid' : 'btn-primary'}>
              {options.confirmLabel ?? 'Confirm'}
            </button>
          </div>
        </form>
      )}
    </dialog>
  );
}
