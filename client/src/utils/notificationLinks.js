// Where a notification's related item can be opened, per role. Only pages that role can reach are
// linked; anything else (or an unknown kind) has no link.
import { pageName } from './navigation.js';

const ROUTES = {
  student: {
    extraHoursRequest: (id) => `extraHours/${id}`,
    extraHoursReversal: () => 'wallet',
    graduationPlan: () => 'myGraduationPlan',
    exitExamRequest: () => 'myGraduationPlan',
    slotChangeRequest: () => 'slotRequests',
    waitlistEntry: () => 'waitlists',
    courseRequest: () => 'waitlists',
  },
  advisor: {
    advisorAssignment: () => 'students',
    courseRequest: () => 'students',
    slotChangeRequest: () => 'slotRequests',
    graduationPlan: () => 'submittedPlans',
    exitExamRequest: () => 'submittedPlans',
    extraHoursRequest: () => 'students',
    mandatoryCourseRemovalRequest: () => 'students',
    academicTerm: () => 'students',
  },
  coordinator: {
    extraHoursRequest: () => 'extraHoursRequests',
    mandatoryCourseRemovalRequest: () => 'removalRequests',
    graduationPlan: () => 'submittedPlans',
    exitExamRequest: () => 'submittedPlans',
    slotChangeRequest: () => 'slotRequests',
  },
};

// Student pages above are only for advising students.
const allowed = (user) => user?.role !== 'student' || user.profile?.studentType === 'advising';

export function notificationLink(related, user) {
  if (related?.kind === 'officeHourBooking' && ['student', 'advisor'].includes(user?.role)) {
    return { href: '#myOfficeHours', label: 'Open my office hours' };
  }
  const route = related && allowed(user) ? ROUTES[user?.role]?.[related.kind]?.(related.id) : null;
  if (!route) return null;
  return { href: `#${route}`, label: `Open ${pageName(route) ?? 'related page'}` };
}
