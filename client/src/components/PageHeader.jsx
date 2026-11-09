// The one page heading: optional badge (role / context), the h1, a one-line subtitle and the
// page's primary action(s) on the right (full width on phones). Put a BackLink above it.
export function PageHeader({ badge, title, subtitle, actions, className = '' }) {
  return (
    <header className={`page-header ${className}`.trim()}>
      <div className="page-header-text">
        {badge}
        <h1>{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {actions && <div className="page-header-actions no-print">{actions}</div>}
    </header>
  );
}
