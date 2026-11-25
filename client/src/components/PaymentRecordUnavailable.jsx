import { BackLink } from './BackLink.jsx';
import { EmptyState } from './EmptyState.jsx';
import { Navbar } from './Navbar.jsx';
import { PageHeader } from './PageHeader.jsx';

export function PaymentRecordUnavailable() {
  return <div className="page">
    <Navbar />
    <main className="page-main">
      <BackLink />
      <PageHeader title="Payment record unavailable" />
      <EmptyState title="Access restricted">
        This payment record is unavailable to your account.
      </EmptyState>
    </main>
  </div>;
}
