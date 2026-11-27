import { useAuth } from '../hooks/useAuth.js';
import { usePendingWork } from '../hooks/usePendingWork.js';
import { useUnreadNotificationCount } from '../hooks/useUnreadNotificationCount.js';
import './DashboardAttention.css';

// Where each kind of pending request is decided, so a count opens the right list.
const REQUEST_PAGES = {
  slotChange: 'slotRequests',
  mandatoryCourseRemoval: 'removalRequests',
  extraHours: 'extraHoursRequests',
  exitExam: 'submittedPlans',
  graduationPlan: 'submittedPlans',
};

const REQUEST_LABELS = {
  slotChange: ['slot-change request', 'slot-change requests'],
  mandatoryCourseRemoval: ['course-removal request', 'course-removal requests'],
  extraHours: ['extra-hours request', 'extra-hours requests'],
  exitExam: ['exit-exam request', 'exit-exam requests'],
  graduationPlan: ['graduation plan to review', 'graduation plans to review'],
};
const plural = (count, [one, many]) => (count === 1 ? one : many);

function Tile({ href, count, label }) {
  return (
    <a className="card attention-tile" href={href}>
      <span className="attention-count">{count}</span>
      <span className="attention-label">{label}</span>
    </a>
  );
}

// The Coordinator's open requests by type (#122 data), each linking to the list where it is decided.
function CoordinatorRequests() {
  const { data, error, loading } = usePendingWork('requestType');
  if (loading || error || !data) return null;
  return data.groups
    .filter((group) => group.key !== 'none' && group.count > 0)
    .map((group) => (
      <Tile key={group.key} href={`#${REQUEST_PAGES[group.key] ?? 'pendingWork'}`} count={group.count}
        label={plural(group.count, REQUEST_LABELS[group.key] ?? [group.label, group.label])} />
    ));
}

// The dashboard only shows what needs the user now; the navigation already lists every page.
export function DashboardAttention() {
  const { user } = useAuth();
  const unread = useUnreadNotificationCount(user?.id);
  const isCoordinator = user?.role === 'coordinator';

  return (
    <section className="attention" aria-labelledby="attention-title">
      <h2 id="attention-title">Needs your attention</h2>
      <div className="attention-row">
        {unread > 0 && <Tile href="#notifications" count={unread} label={plural(unread, ['unread notification', 'unread notifications'])} />}
        {isCoordinator && <CoordinatorRequests />}
      </div>
    </section>
  );
}
