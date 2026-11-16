import { LoadingState } from '../components/LoadingState.jsx';
import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { SwapRequestHistory } from '../components/SwapRequestHistory.jsx';
import { WeekCalendar } from '../components/WeekCalendar.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useSwapRequest } from '../hooks/useSwapRequest.js';
import { useSwapCandidates } from '../hooks/useSwapCandidates.js';
import { capitalize, dayList, toMeetings } from '../utils/scheduleFormat.js';
import './SwapGroupsPage.css';
import './ScheduleTemplatePage.css';
import './StudentSchedulePage.css';

function groupLabel(group) {
  return `${group.major} · Semester ${group.semester} · Group ${group.groupNumber}`;
}

function deadlineLabel(deadline) {
  if (!deadline) return 'Not announced';
  const date = new Date(deadline);
  return `${date.toLocaleDateString()}${date < new Date() ? ' (passed)' : ''}`;
}

// #34 eligible swap groups plus the #35 whole-schedule swap request, the #36
// open swap requests from other students and the #38 history of my own requests.
// The current group and schedule stay read-only; the destination groups are
// multi-selectable.
export function SwapGroupsPage({ onBack }) {
  const [tab, setTab] = useState('request');
  const {
    data, groups, selected, canSubmit, preview, weekDays,
    loading, error, formError, success, submitting, withdrawing,
    refresh, toggle, selectPreview, submit, withdraw,
  } = useSwapRequest();

  const deadlinePassed = Boolean(data?.term?.swapDeadline && new Date(data.term.swapDeadline) < new Date());
  const activeRequest = data?.request ?? null;

  return <div className="page template-page">
    <Navbar />
    <main className="page-main template-main">
      <BackLink onClick={onBack} />
      <PageHeader badge={<span className="badge badge-mint">Whole-schedule swap</span>}
        title={<>Swap your whole <span className="coral-text">schedule</span></>}
        subtitle="Your current group and schedule are fixed by the Coordinator. Select one or more desired groups with exactly the same subjects and submit your request before the deadline. You can also browse open requests from students who want to take your group." />

      <SectionTabs label="Swap page sections" active={tab} onChange={setTab} tabs={[
        { id: 'request', label: 'Your swap request' },
        { id: 'open', label: 'Open swap requests' },
        { id: 'history', label: 'Request history' },
      ]} />

      {tab === 'request' && <SwapRequestSection data={data} groups={groups} selected={selected}
        canSubmit={canSubmit} preview={preview} weekDays={weekDays} loading={loading} error={error}
        formError={formError} success={success} submitting={submitting} withdrawing={withdrawing}
        deadlinePassed={deadlinePassed} activeRequest={activeRequest} refresh={refresh} toggle={toggle}
        selectPreview={selectPreview} submit={submit} withdraw={withdraw} />}
      {tab === 'open' && <SwapCandidatesSection />}
      {tab === 'history' && <SwapRequestHistory onSubmitRequest={() => setTab('request')} />}
    </main>
  </div>;
}

// #35: read-only current group and schedule, multi-select desired groups, submit.
// #39 adds the withdraw action on the student's own active request.
function SwapRequestSection({
  data, groups, selected, canSubmit, preview, weekDays, loading, error, formError,
  success, submitting, withdrawing, deadlinePassed, activeRequest, refresh, toggle, selectPreview, submit, withdraw,
}) {
  const { confirm, dialogProps } = useConfirm();
  return <>
    <ConfirmDialog {...dialogProps} />
    {loading && <LoadingState label="Loading your swap information…" rows={4} />}
    {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={() => refresh()}>Try again</button></section>}

    {!loading && !error && data && <>
      <section className="card template-details" aria-label="Your current group and schedule">
        <div className="schedule-summary">
          <div className="schedule-summary-item"><span className="form-label">Your group</span>
            <p>{data.currentGroup ? `Group ${data.currentGroup}` : 'Not assigned'}</p></div>
          <div className="schedule-summary-item"><span className="form-label">Term</span>
            <p>{data.term ? `${capitalize(data.term.season)} ${data.term.academicYear}` : 'No term configured'}</p></div>
          <div className="schedule-summary-item"><span className="form-label">Swap deadline</span>
            <p>{deadlineLabel(data.term?.swapDeadline)}</p></div>
          <div className="schedule-summary-item"><span className="form-label">Your subjects</span>
            {data.courseCodes.length ? <div className="swap-codes">{data.courseCodes.map((code) =>
              <span className="badge badge-cloud" key={code}>{code}</span>)}</div> : <p>None yet</p>}</div>
        </div>
      </section>

      {success && <div className="alert-success" role="status">{success}</div>}
      {formError && <div className="alert-error" role="alert">{formError}</div>}
      {!formError && data.message &&
        <p className="template-muted swap-note" role="status">{data.message}</p>}

      {data.currentSchedule && <section className="card template-preview"
        aria-label="Your current weekly schedule (read only)">
        <div className="template-section-heading">
          <h2>Your current weekly schedule</h2>
          <span className="badge badge-cloud">Read only</span>
        </div>
        <p className="template-muted">Group {data.currentGroup} · {data.currentSchedule.courses.length} courses ·
          {' '}{data.currentSchedule.totalCreditHours} credit hours · Days off: {dayList(data.currentSchedule.daysOff)}</p>
        <WeekCalendar meetings={toMeetings(data.currentSchedule.courses)} weekDays={weekDays}
          emptyDayLabel="No classes" markDaysOff />
      </section>}

      {activeRequest && <section className="card card-sage template-details" aria-label="Your active swap request">
        <div className="template-section-heading">
          <h2>Your active swap request</h2>
          <span className="badge badge-mint">Open</span>
        </div>
        <p className="template-muted">Submitted {new Date(activeRequest.submittedAt).toLocaleString()}.
          Desired groups: {activeRequest.desiredGroupNumbers.map((number) => number).join(', ')}.
          It stays open until another student completes it; you can submit again once it is no longer active.</p>
        <div className="swap-submit-row">
          <button type="button" className="btn-ghost" disabled={Boolean(withdrawing || submitting)}
            onClick={async () => {
              if (!(await confirm({
                title: 'Withdraw this swap request?',
                message: 'It will close and can be submitted again before the deadline.',
                confirmLabel: 'Withdraw request', cancelLabel: 'Keep request', destructive: true,
              }))) return;
              withdraw();
            }}>
            {withdrawing ? 'Withdrawing…' : 'Withdraw request'}
          </button>
        </div>
      </section>}

      <section className="card template-details" aria-label="Eligible groups">
        <div className="template-section-heading">
          <h2>Eligible groups</h2>
          <button type="button" className="btn-ghost" disabled={loading || submitting}
            onClick={() => refresh()}>Reload groups</button>
        </div>
        <p className="template-muted">Only groups in this term with exactly the same subjects as yours are listed.
          Select the groups you would accept.</p>
        {groups.length ? <ul className="selectable-list" aria-label="Select desired groups">
          {groups.map((group) => <li key={group.templateId}>
            <div className={`selectable-list-row swap-group-row${activeRequest ? ' swap-group-row-locked' : ''}`}>
              <label className="swap-option-choose">
                <input type="checkbox" checked={selected.includes(group.groupNumber)}
                  disabled={!canSubmit} onChange={() => toggle(group.groupNumber)}
                  aria-label={`Select ${groupLabel(group)} as a desired group`} />
                <span><strong>{groupLabel(group)}</strong></span>
              </label>
              <span className="swap-list-summary">{group.courses.length} courses ·
                {group.totalCreditHours} credit hours · Days off: {dayList(group.daysOff)}</span>
              <button type="button" className={`badge ${preview?._id === group._id ? 'badge-mint' : 'badge-cloud'}`}
                onClick={() => selectPreview(preview?._id === group._id ? '' : group._id)}>
                {preview?._id === group._id ? 'Selected' : 'View schedule'}
              </button>
            </div>
          </li>)}
        </ul> : <p className="template-empty">{data.message || 'No eligible groups right now.'}</p>}
        {groups.length > 0 && <div className="swap-submit-row">
          <button type="button" className="btn-primary" disabled={!canSubmit || !selected.length || submitting}
            onClick={submit}>{submitting ? 'Submitting…' : `Submit swap request${selected.length ? ` (${selected.length})` : ''}`}</button>
          {!canSubmit && !activeRequest && deadlinePassed &&
            <span className="form-label">Submissions ended: the swap deadline has passed</span>}
        </div>}
      </section>

      {preview && <section className="card template-preview" aria-label={`${groupLabel(preview)} weekly schedule`}>
        <h2>Group {preview.groupNumber} weekly schedule</h2>
        <p className="template-muted">{groupLabel(preview)}. Every lecture, tutorial and lab with its time and room.</p>
        <WeekCalendar meetings={toMeetings(preview.courses)} weekDays={weekDays} emptyDayLabel="No classes" markDaysOff />
      </section>}
    </>}
  </>;
}

// #36: open requests this student can complete — anonymous, one card per request
// with the requester's current group, desired groups and full weekly schedule.
// #37 adds the completion action with confirmation and clear error states.
function SwapCandidatesSection() {
  const { confirm, dialogProps } = useConfirm();
  const {
    requests, message, weekDays, loading, error, formError, success, completingId,
    expandedId, refresh, toggleExpanded, complete,
  } = useSwapCandidates();

  // #37 asks for confirmation before completing an irreversible exchange.
  async function confirmComplete(candidate) {
    if (!(await confirm({
      title: 'Complete this swap?',
      message: `You would move into group ${candidate.currentGroupNumber} and the other student into yours. This cannot be undone.`,
      confirmLabel: 'Complete swap', cancelLabel: 'Not now',
    }))) return;
    complete(candidate);
  }

  if (loading) return <LoadingState label="Loading open swap requests…" rows={3} />;
  if (error) return <section className="card"><p className="alert-error" role="alert">{error}</p>
    <button type="button" className="btn-ghost" onClick={() => refresh()}>Try again</button></section>;

  return <><ConfirmDialog {...dialogProps} /><section className="card template-details" aria-label="Open swap requests">
    <div className="template-section-heading">
      <h2>Open swap requests</h2>
      <button type="button" className="btn-ghost" onClick={() => refresh()}>Reload requests</button>
    </div>
    <p className="template-muted">These students share your exact subjects and want your group. Completing a swap
      moves you into their group and them into yours; identities stay hidden here.</p>
    {success && <div className="alert-success" role="status">{success}</div>}
    {formError && <div className="alert-error" role="alert">{formError}</div>}
    {requests.length ? <ul className="selectable-list" aria-label="Open swap requests">
      {requests.map((candidate) => <li key={candidate.id}>
        <div className="swap-candidate">
          <div className="swap-candidate-main">
            <div className="swap-candidate-info">
              <div className="swap-candidate-groups">
                <span className="badge badge-mint">Current: Group {candidate.currentGroupNumber}</span>
                <span className="form-label">Wants</span>
                {candidate.desiredGroupNumbers.map((number) =>
                  <span className="badge badge-cloud" key={number}>Group {number}</span>)}
              </div>
              <span className="swap-list-summary">{candidate.schedule.courses.length} courses ·
                {candidate.schedule.totalCreditHours} credit hours ·
                Days off: {dayList(candidate.schedule.daysOff)}</span>
            </div>
            <div className="swap-candidate-actions">
              <button type="button" className={`badge ${expandedId === candidate.id ? 'badge-mint' : 'badge-cloud'}`}
                onClick={() => toggleExpanded(candidate.id)}
                aria-expanded={expandedId === candidate.id}>
                {expandedId === candidate.id ? 'Hide schedule' : 'View schedule'}
              </button>
              <button type="button" className="btn-primary" disabled={Boolean(completingId)}
                onClick={() => confirmComplete(candidate)}>
                {completingId === candidate.id ? 'Completing…' : 'Complete swap'}
              </button>
            </div>
          </div>
          {expandedId === candidate.id && <div className="swap-candidate-calendar">
            <p className="template-muted">Group {candidate.currentGroupNumber} · every lecture, tutorial and lab
              with its time and room.</p>
            <WeekCalendar meetings={toMeetings(candidate.schedule.courses)} weekDays={weekDays}
              emptyDayLabel="No classes" markDaysOff />
          </div>}
        </div>
      </li>)}
    </ul> : <p className="template-empty">{formError ? 'Reload to see the current open requests.' : message || 'No open swap requests right now.'}</p>}
  </section></>;
}
