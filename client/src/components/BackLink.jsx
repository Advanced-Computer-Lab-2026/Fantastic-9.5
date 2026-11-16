import './BackLink.css';

// The one "back" control used by every page. Pass `href` to navigate by hash route, or
// `onClick` for in-page steps (e.g. closing a detail view) and guarded navigation.
// At the top of a page (a direct child of .page-main) it is a round chevron button beside the page
// title; elsewhere it is a pill with its label. `variant="icon"` forces the round button.
export function BackLink({ label = 'dashboard', href, onClick, disabled = false, className = '', variant = '' }) {
  const icon = variant === 'icon';
  const classes = `${icon ? 'back-link-icon' : 'back-link'} no-print ${className}`.trim();
  const content = <>
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false"><path d="M14.5 6l-6 6 6 6" /></svg>
    <span className={icon ? 'visually-hidden' : 'back-link-label'}>Back to {label}</span>
  </>;
  if (href && !disabled) return <a href={href} className={classes}>{content}</a>;
  return <button type="button" className={classes} disabled={disabled} onClick={onClick}>{content}</button>;
}
