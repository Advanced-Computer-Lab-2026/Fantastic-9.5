import { useCallback, useEffect, useRef, useState } from 'react';
import { getWaitlistOptionsApi, joinWaitlistApi, leaveWaitlistApi, listMyWaitlistsApi, requestCourseApi, withdrawCourseRequestApi } from '../api/waitlistsApi.js';
import { groupLabel } from '../utils/waitlistFormat.js';

// Advising student's waitlists: this term's groups (options), their own places (mine), join and leave,
// and requests to the Advisor for groups of courses not yet scheduled.
export function useWaitlists() {
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState(null);
  const [pending, setPending] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const action = useRef(null);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([getWaitlistOptionsApi(controller.signal), listMyWaitlistsApi(controller.signal)])
      .then(([options, mine]) => { if (!controller.signal.aborted) setResult({ version, options, mine }); })
      .catch((error) => { if (!controller.signal.aborted) setResult({ version, error: error.message }); });
    return () => controller.abort();
  }, [version]);
  useEffect(() => () => action.current?.abort(), []);

  const reload = useCallback(() => setVersion((value) => value + 1), []);

  async function run(key, call, success) {
    if (action.current) return;
    const controller = new AbortController();
    action.current = controller;
    setPending(key); setNotice(''); setActionError('');
    try {
      const data = await call(controller.signal);
      if (!controller.signal.aborted) setNotice(success(data));
    } catch (error) {
      if (!controller.signal.aborted) setActionError(error.message);
    } finally {
      if (!controller.signal.aborted) { setPending(''); reload(); }
      if (action.current === controller) action.current = null;
    }
  }

  const join = (course, group) => run(group.slotId, (signal) => joinWaitlistApi({ offering: course.offeringId, slot: group.slotId }, signal),
    (data) => `You are on the ${course.code} ${groupLabel(group.type, group.groupNumber)} waitlist`
      + `${data.entry.position ? ` · position ${data.entry.position}` : ''}. You will be notified when a seat opens.`);
  const leave = (entry) => run(entry.id, (signal) => leaveWaitlistApi(entry.id, signal),
    () => `You left the ${entry.course?.code ?? 'course'} ${entry.group ? groupLabel(entry.slotType, entry.group.groupNumber) : entry.slotType} waitlist. Your schedule has not changed.`);

  const requestCourse = (course, group, note) => run(group.slotId,
    (signal) => requestCourseApi({ offering: course.offeringId, slot: group.slotId, note }, signal),
    () => `Request for ${course.code} ${groupLabel(group.type, group.groupNumber)} sent to your Advisor. You will be notified of their decision.`);
  const withdrawRequest = (course) => run(course.request.id, (signal) => withdrawCourseRequestApi(course.request.id, signal),
    () => `You withdrew your request for ${course.code}.`);

  const current = result?.version === version;
  // The last loaded data stays while a refresh runs, so the page keeps the student's selection.
  return { options: result?.options ?? null, mine: result?.mine ?? null,
    error: current ? result.error ?? '' : '', loading: !current, pending, notice, actionError, reload, join, leave, requestCourse, withdrawRequest };
}
