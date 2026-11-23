import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ScheduleActivityTable } from '../components/ScheduleActivityTable.jsx';

// #123: global history of schedule processing and reopening for all advising students.
export function ScheduleActivityPage({ onBack }) {
  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink onClick={onBack} />
        <PageHeader
          title={<>Schedule <span className="coral-text">history</span></>} />
        <ScheduleActivityTable />
      </main>
    </div>
  );
}
