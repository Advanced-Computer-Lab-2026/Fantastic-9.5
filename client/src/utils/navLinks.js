// The pages each role may open, grouped as in the navigation. Shared by the Navbar and the dashboard.
const STUDENT_DIRECTORY_LINK = { page: 'students', label: 'Student directory' };
const SCHEDULE_LINK = { page: 'schedule', label: 'My schedule' };
const CALENDAR_LINK = { page: 'calendar', label: 'Calendar' };
const SCHEDULE_HISTORY_LINK = { page: 'scheduleActivity', label: 'Schedule history' };
const FINANCE_LINK = { page: 'extraHoursFinance', label: 'Extra hours finance' };
const PLAN_REQUESTS_LINK = { page: 'submittedPlans', label: 'Graduation plans' };
const SLOT_REQUESTS_LINK = { page: 'slotRequests', label: 'Slot changes' };
const BOOK_OFFICE_HOURS_LINK = { page: 'bookOfficeHours', label: 'Office hours' };
const MY_OFFICE_HOURS_LINK = { page: 'myOfficeHours', label: 'My office hours' };

export const ROLE_GROUPS = {
  admin: [
    { label: 'Students', links: [STUDENT_DIRECTORY_LINK] },
    { label: 'Academic setup', links: [
      { page: 'terms', label: 'Terms' },
      { page: 'catalogue', label: 'Catalogue' },
      { page: 'courseOfferings', label: 'Course offerings' },
      SCHEDULE_HISTORY_LINK,
    ] },
    { label: 'Finance', links: [FINANCE_LINK] },
  ],
  coordinator: [
    { label: 'Scheduling', links: [
      { page: 'pendingWork', label: 'Pending work' },
      STUDENT_DIRECTORY_LINK,
      { page: 'templates', label: 'Templates' },
      { page: 'seatManagement', label: 'Seat management' },
      { page: 'advisors', label: 'Advisors' },
      SCHEDULE_HISTORY_LINK,
      { page: 'copilotActivity', label: 'Copilot activity' },
    ] },
    { label: 'Requests', links: [
      PLAN_REQUESTS_LINK,
      SLOT_REQUESTS_LINK,
      { page: 'removalRequests', label: 'Course removals' },
      { page: 'extraHoursRequests', label: 'Extra hours requests' },
      FINANCE_LINK,
    ] },
  ],
  advisor: [
    { label: 'Advising', links: [STUDENT_DIRECTORY_LINK, PLAN_REQUESTS_LINK, SLOT_REQUESTS_LINK] },
    { label: 'Office hours', links: [{ page: 'publishOfficeHours', label: 'Publish office hours' }, MY_OFFICE_HOURS_LINK] },
  ],
};
export const STUDENT_GROUPS = {
  normal: [
    { label: 'Scheduling', links: [SCHEDULE_LINK, { page: 'swapGroups', label: 'Swap groups' }, CALENDAR_LINK, BOOK_OFFICE_HOURS_LINK, MY_OFFICE_HOURS_LINK] },
  ],
  advising: [
    { label: 'Scheduling', links: [SCHEDULE_LINK, SLOT_REQUESTS_LINK, { page: 'waitlists', label: 'Waitlists' }, CALENDAR_LINK, BOOK_OFFICE_HOURS_LINK, MY_OFFICE_HOURS_LINK, { page: 'preferences', label: 'Preferences' }] },
    { label: 'Academics', links: [
      { page: 'academicHistory', label: 'Academic history' },
      { page: 'myGraduationPlan', label: 'Graduation plan' },
    ] },
    { label: 'Finance', links: [{ page: 'wallet', label: 'Wallet' }, { page: 'extraHours', label: 'Extra hours' }] },
  ],
};


export function linkGroupsFor(user) {
  if (!user) return [];
  const groups = (user.role === 'student' ? STUDENT_GROUPS[user.profile?.studentType] : ROLE_GROUPS[user.role]) ?? [];
  return [...groups, { label: 'Projects', links: [{ page: 'bachelorProjects', label: 'Bachelor projects' }] }];
}
