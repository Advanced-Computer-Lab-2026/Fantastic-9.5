import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { MyBookings } from '../components/MyBookings.jsx';
import './OfficeHoursPage.css';

// Advisor: the students who booked their office hours (#98). Students see their bookings in the
// My bookings tab of the Office hours page instead.
export function MyOfficeHoursPage({ role }) {
  return <div className="page"><Navbar /><main className="page-main office-hours-page">
    <BackLink />
    <PageHeader title="My office hours" subtitle="Students who booked your office hours. Times are Cairo time." />
    <MyBookings role={role} />
  </main></div>;
}
