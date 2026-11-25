import { useCallback, useMemo, useState } from 'react';
import { suggestGraduationPlanApi } from '../api/graduationPlansApi.js';
import { termKey } from '../utils/graduationPlanFormat.js';
import { checkPlacement, planFromTerms, planIndex, planTerms } from '../utils/planRules.js';

// State of the metro-line planner (#103): where each course sits, locked stops, the selected course and the
// active stop. Every move is checked with the same rules the server applies; a blocked move is refused here
// and would be refused again on save. "Suggest plan" asks the server and replaces the unlocked placements.
export function usePlanner(studentId, options) {
  const index = useMemo(() => planIndex(options), [options]);
  const [plan, setPlan] = useState(() => planFromTerms(index, options.plan?.terms));
  const [dirty, setDirty] = useState(false);
  const [selectedId, setSelectedId] = useState('');
  const [activeKey, setActiveKey] = useState(() => index.stops[0]?.key ?? '');
  const [feedback, setFeedback] = useState(null); // { tone: 'success' | 'error' | 'info', message, details? }
  const [suggesting, setSuggesting] = useState(false);

  const selected = selectedId ? index.courseById.get(selectedId) : null;
  const clearSelection = useCallback(() => setSelectedId(''), []);

  function update(next) {
    setPlan(next);
    setDirty(true);
  }

  // Places a course at a stop; returns false (with the reason as feedback) when a rule blocks it.
  function place(courseId, stopKey) {
    const course = index.courseById.get(courseId);
    const stop = index.stopByKey.get(stopKey);
    const check = checkPlacement(index, plan, course, stop);
    if (!check.ok) {
      setFeedback({ tone: 'error', message: `${course.code} cannot go to that stop: ${check.reason}.` });
      return false;
    }
    if (!check.here) update({ ...plan, assignments: { ...plan.assignments, [courseId]: stopKey } });
    setSelectedId('');
    setActiveKey(stopKey);
    setFeedback(null);
    return true;
  }

  function remove(courseId) {
    const from = plan.assignments[courseId];
    if (!from || plan.locks.has(from)) return;
    const assignments = { ...plan.assignments };
    delete assignments[courseId];
    update({ ...plan, assignments });
    if (selectedId === courseId) setSelectedId('');
  }

  function toggleLock(stopKey) {
    const locks = new Set(plan.locks);
    if (locks.has(stopKey)) locks.delete(stopKey); else locks.add(stopKey);
    update({ ...plan, locks });
    if (selected && plan.assignments[selected.id] === stopKey) setSelectedId('');
  }

  function select(courseId) {
    setSelectedId((current) => (current === courseId ? '' : courseId));
    setFeedback(null);
  }

  async function suggest() {
    setSuggesting(true);
    setFeedback(null);
    try {
      const result = await suggestGraduationPlanApi(studentId, planTerms(index, plan, { keepLockedEmpty: true }));
      update(planFromTerms(index, result.terms));
      setSelectedId('');
      const firstOpen = result.terms.find((term) => !term.locked && term.courses.length);
      if (firstOpen) setActiveKey(termKey(firstOpen));
      setFeedback(result.unplaced.length
        ? { tone: 'info', message: `Suggested a plan, but ${result.unplaced.length} course${result.unplaced.length === 1 ? '' : 's'} still need a stop. Review it, then save.`,
          details: result.unplaced.map((course) => `${course.code}: ${course.reason}`) }
        : { tone: 'success', message: 'Suggested a plan for every required course. Locked stops and placed electives were kept. Review it, then save.' });
    } catch (error) {
      setFeedback({ tone: 'error', message: error.message, details: error.details });
    } finally {
      setSuggesting(false);
    }
  }

  return {
    index, plan, dirty, selected, activeKey, feedback, suggesting,
    setActiveKey, place, remove, toggleLock, select, suggest, setFeedback,
    clearSelection,
    terms: () => planTerms(index, plan),
  };
}
