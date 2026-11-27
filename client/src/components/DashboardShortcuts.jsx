import { useAuth } from '../hooks/useAuth.js';
import { useUnreadNotificationCount } from '../hooks/useUnreadNotificationCount.js';
import { linkGroupsFor } from '../utils/navLinks.js';
import './DashboardShortcuts.css';

// One line on what each page is for, so a first-time user knows where to go (learnability).
const HINTS = {
  students: 'Find a student and open their record.',
  terms: 'Create terms and set registration and advising dates.',
  catalogue: 'Add, edit, import or delete catalogue courses.',
  courseOfferings: 'Create offerings and their lecture, tutorial and lab groups.',
  scheduleActivity: 'See every schedule processing and reopening, and export it.',
  extraHoursFinance: 'Search payments and deferred charges, refund or cancel.',
  pendingWork: 'Every student’s workflow status and what is waiting on you.',
  templates: 'Standard schedules by major, semester and study group.',
  advisors: 'Add or remove advisors from the advising system.',
  submittedPlans: 'Review submitted graduation plans.',
  slotRequests: 'Slot-change requests and their decisions.',
  removalRequests: 'Mandatory-course removal requests to decide.',
  extraHoursRequests: 'Extra-hours requests and their settlement.',
  schedule: 'Your weekly timetable and registered courses.',
  swapGroups: 'Swap your whole schedule with another group.',
  calendar: 'Sync your processed schedule with Google Calendar.',
  preferences: 'Tell your advisor your scheduling preferences.',
  academicHistory: 'Completed, current and remaining courses, and transcripts.',
  myGraduationPlan: 'Your accepted graduation plan and exit-exam status.',
  wallet: 'Your wallet balance and transactions.',
  extraHours: 'Approved extra hours, payment and receipts.',
};

// The dashboard's "Your work" panel: the signed-in role's pages grouped as in the navigation,
// with the unread notification count first.
export function DashboardShortcuts() {
  const { user } = useAuth();
  const unread = useUnreadNotificationCount(user?.id);
  const seen = new Set();
  const links = linkGroupsFor(user).flatMap(({ label, links: groupLinks }) => groupLinks
    .filter((link) => !seen.has(link.page) && seen.add(link.page))
    .map((link) => ({ ...link, group: label })));

  return (
    <section className="dashboard-shortcuts" aria-labelledby="dashboard-shortcuts-title">
      <h2 id="dashboard-shortcuts-title">Your work</h2>
      <div className="dashboard-shortcut-grid">
        <a className="card dashboard-shortcut" href="#notifications">
          <span className="dashboard-shortcut-group">Updates</span>
          <span className="dashboard-shortcut-title">Notifications</span>
          <span className="dashboard-shortcut-hint">
            {unread == null ? 'Your latest updates.' : unread === 0 ? 'You are all caught up.' : `${unread} unread`}
          </span>
        </a>
        {links.map((link) => (
          <a key={link.page} className="card dashboard-shortcut" href={`#${link.page}`}>
            <span className="dashboard-shortcut-group">{link.group}</span>
            <span className="dashboard-shortcut-title">{link.label}</span>
            {HINTS[link.page] && <span className="dashboard-shortcut-hint">{HINTS[link.page]}</span>}
          </a>
        ))}
      </div>
    </section>
  );
}
