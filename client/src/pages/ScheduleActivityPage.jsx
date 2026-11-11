import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ScheduleActivityTable } from '../components/ScheduleActivityTable.jsx';
import { useAuth } from '../hooks/useAuth.js';

// #123: global history of schedule processing and reopening for all advising students.
export function ScheduleActivityPage({ onBack }) {
  const { user } = useAuth();
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink label="dashboard" onClick={onBack} />
        <PageHeader badge={<span className="badge badge-mint">{user.role === 'admin' ? 'Administrator' : 'Coordinator'}</span>}
          title={<>Schedule <span className="coral-text">history</span></>}
          subtitle="Every processing and reopening of an advising student's schedule, recorded automatically." />
        <ScheduleActivityTable />
      </main>
    </div>
  );
}
