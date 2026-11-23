import './IconButton.css';

const svg = { width: 16, height: 16, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false };

const ICONS = {
  refresh: <svg {...svg}><path d="M21 12a9 9 0 0 1-15.5 6.2L3 16" /><path d="M3 21v-5h5" /><path d="M3 12a9 9 0 0 1 15.5-6.2L21 8" /><path d="M21 3v5h-5" /></svg>,
  edit: <svg {...svg}><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" /></svg>,
  check: <svg {...svg}><path d="M20 6 9 17l-5-5" /></svg>,
  delete: <svg {...svg}><path d="M3 6h18" /><path d="M8 6V4a1 1 0 0 1 1-1h6a1 1 0 0 1 1 1v2" /><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" /><path d="M10 11v6" /><path d="M14 11v6" /></svg>,
};

// The site's icon-only button (refresh, edit, delete, check). `label` is both the tooltip and the accessible name,
// so say what it does ("Refresh wallet", "Edit CSEN 503"). `busy` spins the icon while loading and
// disables the button; `size="sm"` fits table rows next to small buttons; `tone="danger"` for delete.
export function IconButton({ icon, label, onClick, disabled = false, busy = false, size = '', tone = '', className = '' }) {
  const classes = ['icon-button', size === 'sm' && 'icon-button-sm', tone === 'danger' && 'icon-button-danger', busy && 'is-busy', className].filter(Boolean).join(' ');
  return (
    <button type="button" className={classes} onClick={onClick} disabled={disabled || busy}
      aria-label={label} title={label} aria-busy={busy || undefined}>
      {ICONS[icon]}
    </button>
  );
}
