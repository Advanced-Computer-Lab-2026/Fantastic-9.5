import { useEffect, useState } from 'react';
import { getAdvisingStudentsApi } from '../api/advisingStudentsApi.js';
import { listOfferingsApi } from '../api/courseOfferingsApi.js';
import { getFinancialRecordsApi } from '../api/extraHoursApi.js';
import { getUnreadNotificationCountApi } from '../api/notificationsApi.js';
import { getPendingWorkApi } from '../api/pendingWorkApi.js';
import { listSlotChangeRequestsApi } from '../api/slotChangeRequestsApi.js';
import { getTermsApi } from '../api/termsApi.js';

// Where each kind of pending request is decided, so an item opens the right list.
const REQUEST_ITEMS = {
  graduationPlan: { page: 'submittedPlans', one: 'graduation plan to review', many: 'graduation plans to review',
    hint: 'Accept or reject submitted plans.' },
  exitExam: { page: 'submittedPlans', one: 'exit-exam request to decide', many: 'exit-exam requests to decide',
    hint: 'Open the Exit exams tab of Graduation plans.' },
  mandatoryCourseRemoval: { page: 'removalRequests', one: 'course-removal request to decide', many: 'course-removal requests to decide',
    hint: 'Approve or reject mandatory-course removals.' },
  extraHours: { page: 'extraHoursRequests', one: 'extra-hours request to decide', many: 'extra-hours requests to decide',
    hint: 'Approve or reject requested extra credit hours.' },
  slotChange: { page: 'slotRequests', one: 'slot-change request to decide', many: 'slot-change requests to decide',
    hint: 'Compare alternatives and approve or reject.' },
};
const OPEN_SCHEDULES = ['Not Started', 'Draft', 'Reopened'];

const item = (key, count, page, [one, many], hint) => ({ key, count, page, label: count === 1 ? one : many, hint });

async function unread() {
  const { unreadCount } = await getUnreadNotificationCountApi();
  return [item('notifications', unreadCount, 'notifications', ['unread notification', 'unread notifications'], 'Updates about requests and schedules.')];
}

// Paid or deferred charges on cancelled extra-hours requests still have to be refunded or cancelled (#102, #120).
async function reversals() {
  const data = await getFinancialRecordsApi({});
  const records = Array.isArray(data) ? data : data?.records ?? [];
  const due = records.filter((record) => record.request?.cancelledAt && (record.canRefund || record.canCancel)).length;
  return [item('reversals', due, 'extraHoursFinance', ['charge to refund or cancel', 'charges to refund or cancel'],
    'Cancelled extra-hours requests with a paid or deferred charge.')];
}

async function coordinatorRequests() {
  const { groups = [] } = await getPendingWorkApi({ groupBy: 'requestType' });
  return groups.filter((group) => REQUEST_ITEMS[group.key]).map((group) => {
    const spec = REQUEST_ITEMS[group.key];
    return item(group.key, group.count, spec.page, [spec.one, spec.many], spec.hint);
  });
}

async function advisorItems(userId) {
  const [slots, students] = await Promise.all([
    listSlotChangeRequestsApi({ page: 1, filters: { status: 'pending' } }),
    getAdvisingStudentsApi({ assignedAdvisor: userId }),
  ]);
  const open = (students?.students ?? []).filter((student) => OPEN_SCHEDULES.includes(student.workflowStatus)).length;
  return [
    item('slotChange', slots?.total ?? 0, 'slotRequests', ['slot-change request to decide', 'slot-change requests to decide'],
      'Requests from your advising students.'),
    item('openSchedules', open, 'students', ['schedule to build or finish', 'schedules to build or finish'],
      'Your students whose schedule is not started, a draft or reopened.'),
  ];
}

// Offerings in current and upcoming terms that students cannot see yet (#27).
async function unpublishedOfferings() {
  const today = new Date().toISOString().slice(0, 10);
  const terms = (await getTermsApi()).filter((term) => !term.termEndDate || term.termEndDate.slice(0, 10) >= today);
  const lists = await Promise.all(terms.map((term) => listOfferingsApi({ termId: term._id, publication: 'unpublished' })));
  const count = lists.reduce((sum, list) => sum + (Array.isArray(list) ? list.length : list?.offerings?.length ?? 0), 0);
  return [item('unpublished', count, 'courseOfferings', ['unpublished course offering', 'unpublished course offerings'],
    'Offerings in current or upcoming terms that students cannot see yet.')];
}

const SOURCES = {
  coordinator: () => [unread(), coordinatorRequests(), reversals()],
  advisor: (userId) => [unread(), advisorItems(userId)],
  admin: () => [unread(), reversals(), unpublishedOfferings()],
};

// The staff dashboard: every open action item for the signed-in role, with only non-zero counts shown.
// A source that fails is reported without hiding the ones that loaded.
export function useActionItems(user) {
  const [reloadKey, setReloadKey] = useState(0);
  const [state, setState] = useState({ key: null, items: [], failed: false });
  const key = `${user?.id}|${user?.role}|${reloadKey}`;

  useEffect(() => {
    const sources = SOURCES[user?.role];
    if (!sources) return undefined;
    let active = true;
    Promise.allSettled(sources(user.id)).then((results) => {
      if (!active) return;
      const items = results.filter((result) => result.status === 'fulfilled').flatMap((result) => result.value)
        .filter((entry) => entry.count > 0);
      setState({ key, items, failed: results.some((result) => result.status === 'rejected') });
    });
    return () => { active = false; };
  }, [key, user?.id, user?.role]);

  const current = state.key === key;
  return {
    items: current ? state.items : [],
    failed: current && state.failed,
    loading: !current,
    reload: () => setReloadKey((value) => value + 1),
  };
}
