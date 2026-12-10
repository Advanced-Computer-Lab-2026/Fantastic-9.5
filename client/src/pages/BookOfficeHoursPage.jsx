import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { EmptyState } from '../components/EmptyState.jsx';

// Student: book a free office-hours slot with an advisor (#98).
export function BookOfficeHoursPage() {
  return <div className="page"><Navbar /><main className="page-main">
    <BackLink />
    <PageHeader title="Book office hours" subtitle="Pick an advisor, a day and a free slot." />
    <EmptyState title="Coming soon">Booking office hours is being built.</EmptyState>
  </main></div>;
}
