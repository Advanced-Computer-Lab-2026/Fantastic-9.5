import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

// Advisor: publish office hours and block slots (#98).
export function PublishOfficeHoursPage() {
  return <div className="page"><Navbar /><main className="page-main">
    <BackLink />
    <PageHeader title="Publish office hours" subtitle="Open time slots students can book." />
    <EmptyState title="Coming soon">Publishing office hours is being built.</EmptyState>
  </main></div>;
}
