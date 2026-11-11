import './SectionTabs.css';

// Sub-navigation inside a page (e.g. Search / All / Create). `tabs` is [{ id, label }].
export function SectionTabs({ tabs, active, onChange, label = 'Page sections' }) {
  return (
    <nav className="section-tabs no-print" aria-label={label}>
      {tabs.map((tab) => (
        <button key={tab.id} type="button" className="section-tab"
          aria-current={active === tab.id ? 'page' : undefined}
          onClick={() => onChange(tab.id)}>
          {tab.label}
        </button>
      ))}
    </nav>
  );
}
