import { useEffect, useState } from 'react';
import { ConfirmDialog } from './ConfirmDialog.jsx';
import { ElectiveSeatPicker } from './ElectiveSeatPicker.jsx';
import { ElectiveSeats } from './ElectiveSeats.jsx';
import { Icon } from './Icon.jsx';
import { MetroLine } from './MetroLine.jsx';
import { PlannerCoursePanel } from './PlannerCoursePanel.jsx';
import { StopDetails } from './StopDetails.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { usePlanner } from '../hooks/usePlanner.js';
import { termLabel } from '../utils/graduationPlanFormat.js';
import {
  checkPlacement, coursesAt, electivesPlaced, examBranch, fitsNowhere, graduationAfter, stopHours, submitReadiness,
  whatFits,
} from '../utils/planRules.js';
import './GraduationPlanner.css';

// The Advisor's metro-line planner for one advising student (#103–#107). Select a course, then click a green
// stop; blocked stops say why. Save keeps a private draft (#106); Submit (#107) is enabled only when the plan
// is complete, and the server re-checks every rule on both. The student's single remaining failed course waits on a
// bypass circle under the line until it is placed (#103). Clicking the circle selects it like any course: green stops
// take it, and once placed the circle is gone. When no stop takes it, every stop is grey and a button opens the Exit
// exam tab (`onOpenExitExam`) to request one (#108). `exitExam` is the useExitExamRequests result, shared with that tab.
export function GraduationPlanner({ studentId, options, exitExam, saving, onSave, onSubmit, onDelete, onOpenExitExam }) {
  const planner = usePlanner(studentId, options);
  const { index, plan, selected } = planner;
  const [pickerOpen, setPickerOpen] = useState(false);
  const { confirm, dialogProps } = useConfirm();
  const readiness = submitReadiness(index, plan);
  const placedCount = Object.keys(plan.assignments).length;
  const electivesFull = electivesPlaced(index, plan).length >= index.electivesNeeded;
  const busy = saving || planner.suggesting;
  const { clearSelection } = planner;
  const branch = examBranch(index, plan, exitExam?.data);
  // The failed course is being placed and no stop takes it: the exit exam is the way forward (#108).
  const examCourse = branch && selected?.id === branch.id ? selected : null;
  const placedNowhere = Boolean(examCourse) && fitsNowhere(index, plan, examCourse);

  // Escape drops the course being placed.
  useEffect(() => {
    if (!selected) return undefined;
    const onKey = (event) => { if (event.key === 'Escape' && !pickerOpen) clearSelection(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [selected, pickerOpen, clearSelection]);

  const stops = index.stops.map((stop) => {
    const check = selected ? checkPlacement(index, plan, selected, stop) : null;
    return {
      key: stop.key, academicYear: stop.academicYear, season: stop.season,
      hours: stopHours(index, plan, stop.key), cap: stop.creditLimit,
      count: coursesAt(index, plan, stop.key).length,
      state: check && (check.here ? 'here' : check.ok ? 'accept' : 'blocked'),
      reason: check && (check.ok && !check.here ? 'Fits here' : check.reason),
    };
  });
  const { activeKey } = planner;
  const activeStop = index.stopByKey.get(activeKey);
  const last = graduationAfter(index, plan);

  function clickStop(key) {
    if (selected) planner.place(selected.id, key);
    else planner.setActiveKey(key);
  }

  async function submit() {
    const ok = await confirm({
      title: 'Submit this graduation plan?',
      message: 'The Coordinator will review it. After submitting, the whole plan is read-only unless the Coordinator returns it to you.',
      confirmLabel: 'Submit plan', cancelLabel: 'Keep editing',
    });
    if (ok) await onSubmit(planner.terms(), planner.dirty);
  }

  async function remove() {
    const ok = await confirm({
      title: 'Delete this draft?', message: 'The draft plan is removed for good. You can start a new plan afterwards.',
      confirmLabel: 'Delete draft', destructive: true,
    });
    if (ok) await onDelete();
  }

  const feedback = planner.feedback;
  return (
    <section className="card planner" aria-label="Graduation planner">
      <div className="planner-toolbar">
        <button type="button" className="btn-ghost" disabled={busy} onClick={planner.suggest}
          title="Place required courses automatically"><Icon name="sparkle" />{planner.suggesting ? 'Suggesting…' : 'Suggest'}</button>
        <span className="planner-toolbar-spacer" />
        {options.plan && <button type="button" className="btn-ghost btn-icon" disabled={busy} onClick={remove}
          aria-label="Delete draft" title="Delete draft"><Icon name="trash" /></button>}
        <button type="button" className="btn-ghost" disabled={busy || !placedCount || (options.plan && !planner.dirty)}
          title="Save as private draft" onClick={() => onSave(planner.terms())}><Icon name="save" />{saving ? 'Saving…' : 'Save'}</button>
        <button type="button" className="btn-primary" disabled={busy || !readiness.ready} onClick={submit}
          title="Submit to the Coordinator" aria-describedby="planner-readiness"><Icon name="send" />Submit</button>
      </div>

      <ul id="planner-readiness" className="planner-readiness" aria-label="Before you can submit">
        <li className={readiness.missing.length ? 'planner-todo' : 'planner-done'}>
          {readiness.missing.length ? `${readiness.missing.length} required course${readiness.missing.length === 1 ? '' : 's'} not placed` : 'Every required course placed'}
          {readiness.examCovered.length === 1 && ` · ${readiness.examCovered[0].code} covered by its approved exit exam`}
        </li>
        <li className={readiness.electives === index.electivesNeeded ? 'planner-done' : 'planner-todo'}>
          Electives {readiness.electives} / {index.electivesNeeded}</li>
        <li className={readiness.problems.length ? 'planner-todo' : 'planner-done'}>
          {readiness.problems.length ? `${readiness.problems.length} rule problem${readiness.problems.length === 1 ? '' : 's'}` : 'No rule problems'}</li>
        <li className="planner-muted">{planner.dirty ? 'Unsaved changes' : options.plan ? 'Saved as private draft' : 'Not saved yet'}</li>
      </ul>
      {readiness.problems.length > 0 && (
        <ul className="alert-error planner-problems" role="alert">{readiness.problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>
      )}

      {selected && (
        <p className="planner-placing" role="status">
          Placing <strong>{selected.code}</strong> ({selected.creditHours} cr): green stops accept it, dimmed ones say why.
          <button type="button" className="btn-ghost btn-sm btn-icon" aria-label="Cancel placing" title="Cancel (Esc)"
            onClick={planner.clearSelection}><Icon name="close" /></button>
        </p>
      )}
      {feedback && (
        <div className={feedback.tone === 'error' ? 'alert-error' : feedback.tone === 'success' ? 'alert-success' : 'planner-notice'}
          role={feedback.tone === 'error' ? 'alert' : 'status'}>
          <p>{feedback.message}</p>
          {feedback.details?.length > 0 && <ul>{feedback.details.map((detail) => <li key={detail}>{detail}</li>)}</ul>}
        </div>
      )}

      <div className="planner-layout">
        <div className="planner-main">
          <MetroLine stops={stops} activeKey={activeKey} onStopClick={clickStop}
            graduationDetail={last ? `after ${termLabel(last)}` : 'Place courses first'} label="Planner line, one stop per upcoming term"
            branch={branch && { ...branch, active: Boolean(examCourse), actionLabel: examCourse ? 'cancel placing' : 'place it on a term',
              onClick: () => planner.select(branch.id) }} />
          {placedNowhere && (
            <div className="planner-notice planner-no-place" role="status">
              <p><strong>No term can take {branch.code}.</strong>{' '}
                {branch.status === 'pending' && 'Its exit-exam request is waiting for the Coordinator.'}
                {branch.status === 'approved' && 'Its approved exit exam replaces it, so it can stay off the line.'}
                {['none', 'rejected'].includes(branch.status) && 'As the only remaining failed course, it can be replaced by an exit exam.'}</p>
              {['none', 'rejected'].includes(branch.status) && (
                <button type="button" className="btn-primary btn-sm" onClick={() => { clearSelection(); onOpenExitExam(); }}>
                  <Icon name="send" size={16} />Request exit exam</button>
              )}
            </div>
          )}
          <ElectiveSeats index={index} plan={plan} selectedId={selected?.id} editable
            onOpenSeat={() => setPickerOpen(true)} onSelect={planner.select} onRemove={planner.remove} />
          <StopDetails key={activeKey} stop={activeStop} courses={coursesAt(index, plan, activeKey)}
            hours={stopHours(index, plan, activeKey)} cap={activeStop?.creditLimit}
            editable selectedId={selected?.id} fits={activeStop ? whatFits(index, plan, activeStop) : []}
            onSelect={planner.select} onRemove={planner.remove} onAdd={(id) => planner.place(id, activeKey)} />
        </div>
        <PlannerCoursePanel index={index} plan={plan} selectedId={selected?.id} electivesFull={electivesFull}
          onSelect={planner.select} onOpenPicker={() => setPickerOpen(true)} />
      </div>

      <ElectiveSeatPicker open={pickerOpen} index={index} plan={plan} activeKey={activeKey}
        onPlace={(id, key) => { if (planner.place(id, key)) setPickerOpen(false); }} onClose={() => setPickerOpen(false)} />
      <ConfirmDialog {...dialogProps} />
    </section>
  );
}
