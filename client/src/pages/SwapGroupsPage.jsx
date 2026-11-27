import { LoadingState } from '../components/LoadingState.jsx';
import { IconButton } from '../components/IconButton.jsx';
import { useState } from 'react';
import { BackLink } from '../components/BackLink.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { SwapRequestHistory } from '../components/SwapRequestHistory.jsx';
import { WeekCalendar } from '../components/WeekCalendar.jsx';
import { SwapScheduleComparison, SwapScheduleSummary, SwapWeekPreview } from '../components/SwapScheduleComparison.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useSwapRequest } from '../hooks/useSwapRequest.js';
import { useSwapCandidates } from '../hooks/useSwapCandidates.js';
import { capitalize, toMeetings, weekHourRange } from '../utils/scheduleFormat.js';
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
      <PageHeader
        title={<>Swap your whole <span className="coral-text">schedule</span></>} />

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
      {tab === 'open' && <SwapCandidatesSection onCompleted={() => refresh()} />}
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
  const currentSchedule = data?.currentSchedule;
  const currentMeetings = toMeetings(currentSchedule?.courses ?? []);
  const destinations = groups.map((group) => ({ group, meetings: toMeetings(group.courses) }));
  const range = weekHourRange([...currentMeetings, ...destinations.flatMap(({ meetings }) => meetings)]);
  return <>
    <ConfirmDialog {...dialogProps} />
    {loading && <LoadingState label="Loading your swap information…" rows={4} />}
    {error && <section className="card"><p className="alert-error" role="alert">{error}</p>
      <button type="button" className="btn-ghost" onClick={() => refresh()}>Try again</button></section>}

    {!loading && !error && data && <>
      <section className="card template-details" aria-label="Your current group and schedule">
        <div className="schedule-summary">
          <div className="schedule-summary-item"><span className="data-label">Your group</span>
            <p>{data.currentGroup ? `Group ${data.currentGroup}` : 'Not assigned'}</p></div>
          <div className="schedule-summary-item"><span className="data-label">Term</span>
            <p>{data.term ? `${capitalize(data.term.season)} ${data.term.academicYear}` : 'No term configured'}</p></div>
          <div className="schedule-summary-item"><span className="data-label">Swap deadline</span>
            <p>{deadlineLabel(data.term?.swapDeadline)}</p></div>
          <div className="schedule-summary-item"><span className="data-label">Your subjects</span>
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
        <SwapScheduleSummary schedule={currentSchedule} meetings={currentMeetings} />
        <WeekCalendar meetings={currentMeetings} weekDays={weekDays}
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
          <IconButton icon="refresh" label="Reload groups" busy={loading} disabled={submitting}
            onClick={() => refresh()} />
        </div>
        <p className="template-muted">Only groups in this term with exactly the same subjects as yours are listed.
          Select the groups you would accept.</p>
        {groups.length ? <ul className="selectable-list" aria-label="Select desired groups">
          {destinations.map(({ group, meetings }) => {
            const expanded = preview?.templateId === group.templateId;
            const comparisonId = `swap-group-${group.templateId}`;
            return <li key={group.templateId} className="swap-option">
              <div className={`selectable-list-row swap-group-row${activeRequest ? ' swap-group-row-locked' : ''}`}>
                <label className="swap-option-choose">
                  <input type="checkbox" checked={selected.includes(group.groupNumber)}
                    disabled={!canSubmit} onChange={() => toggle(group.groupNumber)}
                    aria-label={`Select ${groupLabel(group)} as a desired group`} />
                  <strong>{groupLabel(group)}</strong>
                </label>
                <SwapScheduleSummary schedule={group} meetings={meetings} />
                <SwapWeekPreview meetings={meetings} weekDays={weekDays} range={range} />
                <button type="button" className="btn-ghost btn-sm swap-open-schedule"
                  onClick={() => selectPreview(expanded ? '' : group.templateId)}
                  aria-expanded={expanded} aria-controls={expanded ? comparisonId : undefined}
                  aria-label={`${expanded ? 'Close full schedule' : 'Open full schedule'} for group ${group.groupNumber}`}>
                  {expanded ? 'Close full schedule' : 'Open full schedule'}
                </button>
              </div>
              {expanded && currentSchedule && <SwapScheduleComparison id={comparisonId} weekDays={weekDays} range={range}
                current={{ groupNumber: data.currentGroup, schedule: currentSchedule, meetings: currentMeetings }}
                destination={{ groupNumber: group.groupNumber, schedule: group, meetings }} />}
            </li>;
          })}
        </ul> : <p className="template-empty">{data.message || 'No eligible groups right now.'}</p>}
        {groups.length > 0 && <div className="swap-submit-row">
          <button type="button" className="btn-primary" disabled={!canSubmit || !selected.length || submitting}
            onClick={submit}>{submitting ? 'Submitting…' : `Submit swap request${selected.length ? ` (${selected.length})` : ''}`}</button>
          {!canSubmit && !activeRequest && deadlinePassed &&
            <span className="form-label">Submissions ended: the swap deadline has passed</span>}
        </div>}
      </section>

    </>}
  </>;
}

// #36: open requests this student can complete — anonymous, one card per request
// with the requester's current group, desired groups and full weekly schedule.
// #37 adds the completion action with confirmation and clear error states.
function SwapCandidatesSection({ onCompleted }) {
  const { confirm, dialogProps } = useConfirm();
  const {
    data, requests, message, weekDays, loading, error, formError, success, completingId,
    expandedId, refresh, toggleExpanded, complete,
  } = useSwapCandidates();

  // #37 asks for confirmation before completing an irreversible exchange.
  async function confirmComplete(candidate) {
    if (!(await confirm({
      title: 'Complete this swap?',
      message: `You would move into group ${candidate.currentGroupNumber} and the other student into yours. This cannot be undone.`,
      confirmLabel: 'Complete swap', cancelLabel: 'Not now',
    }))) return;
    if (await complete(candidate)) onCompleted();
  }

  if (loading) return <LoadingState label="Loading open swap requests…" rows={3} />;
  if (error) return <section className="card"><p className="alert-error" role="alert">{error}</p>
    <button type="button" className="btn-ghost" onClick={() => refresh()}>Try again</button></section>;

  const currentMeetings = toMeetings(data?.currentSchedule?.courses ?? []);
  const candidates = requests.map((candidate) => ({ candidate, meetings: toMeetings(candidate.schedule.courses) }));
  const range = weekHourRange([...currentMeetings, ...candidates.flatMap(({ meetings }) => meetings)]);

  return <><ConfirmDialog {...dialogProps} /><section className="card template-details" aria-label="Open swap requests">
    <div className="template-section-heading">
      <h2>Open swap requests</h2>
      <IconButton icon="refresh" label="Reload swap requests" onClick={() => refresh()} />
    </div>
    <p className="template-muted">These students share your exact subjects and want your group. Completing a swap
      moves you into their group and them into yours; identities stay hidden here.</p>
    {success && <div className="alert-success" role="status">{success}</div>}
    {formError && <div className="alert-error" role="alert">{formError}</div>}
    {requests.length ? <ul className="selectable-list" aria-label="Open swap requests">
      {candidates.map(({ candidate, meetings }) => {
        const expanded = expandedId === candidate.id;
        const comparisonId = `swap-candidate-${candidate.id}`;
        return <li key={candidate.id} className="swap-option swap-candidate">
          <div className="swap-candidate-main">
            <div className="swap-candidate-info">
              <div className="swap-candidate-groups">
                <span className="badge badge-mint">Destination: Group {candidate.currentGroupNumber}</span>
                <span className="data-label">Wants</span>
                {candidate.desiredGroupNumbers.map((number) =>
                  <span className="badge badge-cloud" key={number}>Group {number}</span>)}
              </div>
              <SwapScheduleSummary schedule={candidate.schedule} meetings={meetings} />
            </div>
            <SwapWeekPreview meetings={meetings} weekDays={weekDays} range={range} />
            <div className="swap-candidate-actions">
              <button type="button" className="btn-ghost btn-sm"
                onClick={() => toggleExpanded(candidate.id)}
                aria-expanded={expanded} aria-controls={expanded ? comparisonId : undefined}
                aria-label={`${expanded ? 'Close full schedule' : 'Open full schedule'} for group ${candidate.currentGroupNumber}`}>
                {expanded ? 'Close full schedule' : 'Open full schedule'}
              </button>
              <button type="button" className="btn-primary" disabled={Boolean(completingId)}
                onClick={() => confirmComplete(candidate)}>
                {completingId === candidate.id ? 'Completing…' : 'Complete swap'}
              </button>
            </div>
          </div>
          {expanded && data.currentSchedule && <SwapScheduleComparison id={comparisonId} weekDays={weekDays} range={range}
            current={{ groupNumber: data.currentGroup, schedule: data.currentSchedule, meetings: currentMeetings }}
            destination={{ groupNumber: candidate.currentGroupNumber, schedule: candidate.schedule, meetings }} />}
        </li>;
      })}
    </ul> : <p className="template-empty">{formError ? 'Reload to see the current open requests.' : message || 'No open swap requests right now.'}</p>}
  </section></>;
}
