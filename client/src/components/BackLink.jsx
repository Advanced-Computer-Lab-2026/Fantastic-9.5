import './BackLink.css';

// The one "back" control used by every page. Pass `href` to navigate by hash route, or
// `onClick` for in-page steps (e.g. closing a detail view) and guarded navigation.
export function BackLink({ label = 'dashboard', href, onClick, disabled = false, className = '' }) {
  const classes = `btn-ghost back-link no-print ${className}`.trim();
  const content = <><span aria-hidden="true">←</span> Back to {label}</>;
  if (href && !disabled) return <a href={href} className={classes}>{content}</a>;
  return <button type="button" className={classes} disabled={disabled} onClick={onClick}>{content}</button>;
}
