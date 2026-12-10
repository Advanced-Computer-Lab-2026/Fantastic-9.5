import { useEffect, useRef, useState } from 'react';
import { IconButton } from '../components/IconButton.jsx';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { SectionTabs } from '../components/SectionTabs.jsx';
import { ExtraHoursSettlementForm } from '../components/ExtraHoursSettlementForm.jsx';
import { ExtraHoursPaymentForm } from '../components/ExtraHoursPaymentForm.jsx';
import { ExtraHoursInstallmentForm } from '../components/ExtraHoursInstallmentForm.jsx';
import { ExtraHoursPaymentHistory } from '../components/ExtraHoursPaymentHistory.jsx';
import { ExtraHoursHistoryCard } from '../components/ExtraHoursHistoryCard.jsx';
import { useExtraHours } from '../hooks/useExtraHours.js';
import { ExtraHoursDocument } from '../components/ExtraHoursDocument.jsx';
import { ExtraHoursFinancialRecordDetails } from '../components/ExtraHoursFinancialRecordDetails.jsx';
import { getMyFinancialRecordDetailsApi } from '../api/extraHoursApi.js';
import { useFinancialRecordDetails } from '../hooks/useFinancialRecordDetails.js';
import { isRoute, previousPage, replaceRoute } from '../utils/navigation.js';
import { useExtraHoursSettlement } from '../hooks/useExtraHoursSettlement.js';
import './ExtraHoursPage.css';
import { Select } from '../components/Select.jsx';

const sections = [{ id: 'requests', label: 'Approved requests' }, { id: 'decisions', label: 'Request history' }, { id: 'history', label: 'Payment history' }];

const historyRoute = 'extraHours/history';

function StudentRequestHistory({ studentId, requestId }) {
  const { requests, loading, error, reload } = useExtraHours(studentId, '', { historyOnly: true });
  if (loading) return <LoadingState label="Loading request history…" />;
  if (error) return <section className="card"><p role="alert">{error}</p>
    <button type="button" className="btn-ghost" onClick={reload}>Try again</button></section>;
  const visible = requestId ? requests.filter(item => item.id === requestId) : requests;
  if (!visible.length) return <EmptyState title={requestId ? 'Request unavailable' : 'No extra-hours requests yet'} />;
  return <section aria-label="Extra-hours request history">{visible.map((request) =>
    <ExtraHoursHistoryCard key={request.id} request={request} userRole="student" />)}</section>;
}

export function ExtraHoursPage({ page, studentId }) {
  const [route] = page.split('?');
  const section = route === 'extraHours/decisions' ? 'decisions' : isRoute(page, historyRoute) ? 'history' : 'requests';
  const detailOpen = route.startsWith(`${historyRoute}/`);
  const match = /^extraHours\/history\/(payment|deferred)\/([a-f\d]{24})$/i.exec(route);
  const record = match ? { type: match[1].toLowerCase(), id: match[2] } : null;
  const { detail, loading: detailLoading, error: detailError, status, refresh } =
    useFinancialRecordDetails(record, getMyFinancialRecordDetailsApi);
  const [historyRevision, setHistoryRevision] = useState(0);
  const listPosition = useRef(null);
  const detailMain = useRef(null);

  useEffect(() => {
    if (detailOpen) {
      detailMain.current?.focus({ preventScroll: true });
      window.scrollTo(0, 0);
    } else if (section === 'history' && listPosition.current) {
      const { top, link } = listPosition.current;
      listPosition.current = null;
      const frame = requestAnimationFrame(() => {
        window.scrollTo(0, top);
        link?.focus({ preventScroll: true });
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [detailOpen, section, route]);

  function rememberList(link) {
    listPosition.current = { top: window.scrollY, link };
  }

  function backToHistory() {
    if (previousPage() === historyRoute) window.history.back();
    else replaceRoute(historyRoute);
  }

  function changeSection(next) {
    if (next === section) return;
    replaceRoute(next === 'requests' ? 'extraHours' : `extraHours/${next}`);
  }

  const settlement = useExtraHoursSettlement();
  const { data, loading, error, saving, saveError, reload } = settlement;
  const [selectedId, setSelectedId] = useState({ route: '', id: '' });
  const requestId = section === 'requests' ? route.split('/')[1] : '';
  const activeRequestId = selectedId.route === route ? selectedId.id : requestId;
  const requests = data?.requests ?? [];
  const selected = requests.find((item) => item._id === activeRequestId) ?? (requestId ? null : requests[0]);
  const money = (amount) => new Intl.NumberFormat(undefined, { style: 'currency', currency: data?.currency ?? 'EGP' })
    .format(amount / (data?.minorUnitFactor ?? 100));
  const showPaymentActions = detail?.request?.settlementOption === 'payNow'
    && detail.payment?.method === 'gateway'
    && (['pending', 'failed', 'cancelled'].includes(detail.status)
      || (detail.status === 'succeeded' && !detail.request.activatedAt));
  const showDocument = detail?.request && detail.reference && (
    (detail.payment?.status === 'succeeded' && detail.payment.reference === detail.reference) || detail.status === 'outstanding'
  );

  function refreshPaymentRecord() {
    refresh();
    setHistoryRevision((value) => value + 1);
  }
  return <div className="page"><Navbar />
    {detailOpen && <main className="page-main" ref={detailMain} tabIndex={-1}>
      <BackLink label="payment history" onClick={backToHistory} />
      <PageHeader title={record?.type === 'deferred' ? 'Deferred charge details' : 'Payment details'} />
      {!record ? <EmptyState title="Invalid payment record link">
        Open a record from your payment history.
      </EmptyState> : [401, 403, 404].includes(status) ? <EmptyState title="Payment record unavailable">
        This record may be missing or you may not have permission to view it.
      </EmptyState> : <ExtraHoursFinancialRecordDetails
        detail={detail} loading={detailLoading} error={detailError} onRetry={refresh}>
        {showPaymentActions && <ExtraHoursPaymentForm key={detail.id} recordId={detail.id} money={money}
          request={{ ...detail.request, _id: detail.request.id }} onRecordChange={refreshPaymentRecord} />}
        {showDocument && <ExtraHoursDocument key={detail.id} requestId={detail.request.id} expectedReference={detail.reference} />}
      </ExtraHoursFinancialRecordDetails>}
    </main>}
    <main className={detailOpen ? undefined : "page-main"} hidden={detailOpen}>
    <BackLink />
    <PageHeader
      title={<>Extra-hours <span className="coral-text">settlement</span></>}
      actions={section === 'requests' && <IconButton icon="refresh" label="Reload requests" busy={loading} disabled={saving} onClick={reload} />} />
    <SectionTabs tabs={sections} active={section} onChange={changeSection} label="Extra-hours sections" />
    {section === 'decisions' ? <StudentRequestHistory studentId={studentId} />
      : section === 'history' ? <ExtraHoursPaymentHistory onOpenRecord={rememberList} recordRevision={historyRevision} />
      : loading ? <LoadingState label="Loading approved requests…" /> : error ? <section className="card">
      <p className="alert-error" role="alert">{error}</p><button type="button" className="btn-primary" onClick={reload}>Try again</button>
    </section> : data && requestId && !selected ? <StudentRequestHistory studentId={studentId} requestId={requestId} />
      : data && !requests.length ? <section className="card"><EmptyState title="No approved extra-hours requests"
      action={<button type="button" className="btn-ghost" onClick={reload}>Check again</button>}>
      A Coordinator-approved request will appear here. Contact your Advisor if you are expecting one.
    </EmptyState></section> : selected && <>
      {saveError && <p className="alert-error" role="alert">{saveError} Use Reload requests to review the saved choice before trying again.</p>}
      <section className="card extra-hours-details" aria-labelledby="extra-hours-request-heading">
        <h2 id="extra-hours-request-heading">Approved request</h2>
        <label className="form-group"><span className="form-label">Academic term and request</span>
          <Select disabled={saving} value={selected._id} onChange={(id) => { setSelectedId({ route, id }); settlement.clearFeedback(); }}
            options={requests.map((item) => ({ value: item._id,
              label: `${item.term ? `${item.term.season} ${item.term.academicYear}` : 'Unavailable term'} · ${money(item.totalAmount)}`,
              description: item.decidedAt ? `Approved ${new Date(item.decidedAt).toLocaleDateString()}` : undefined }))} />
        </label>
        <div className="extra-hours-summary">{!selected.settlementOption && <span className="badge badge-cloud">{selected.choiceStatus}</span>}
          <strong>{selected.totalHours} extra credit hours · {money(selected.totalAmount)}</strong></div>
        {selected.decisionNote && <p>Coordinator’s note: {selected.decisionNote}</p>}
        <div className="data-table-wrap"><table className="data-table"><caption>Approved courses and cost</caption>
          <thead><tr><th scope="col">Course</th><th scope="col">Type</th><th scope="col" className="cell-num">Hours</th><th scope="col" className="cell-num">Price per hour</th><th scope="col" className="cell-num">Subtotal</th></tr></thead>
          <tbody>{selected.items.map((item, index) => <tr key={item.course?._id ?? index}>
            <td data-label="Course">{item.course ? `${item.course.code} — ${item.course.name}` : 'Course no longer available'}</td>
            <td data-label="Type">{item.kind === 'repeated' ? 'Repeated' : 'New'}</td><td data-label="Hours" className="cell-num">{item.hours}</td>
            <td data-label="Price per hour" className="cell-num">{money(item.unitPrice)}</td><td data-label="Subtotal" className="cell-num">{money(item.subtotal)}</td>
          </tr>)}</tbody>
        </table></div>
        {selected.settlementOption === 'payNow'
          ? <ExtraHoursPaymentForm key={selected._id} request={selected} money={money} />
          : selected.settlementOption === 'deferred'
            ? <ExtraHoursInstallmentForm key={selected._id} request={selected} money={money} />
            : <ExtraHoursSettlementForm key={`${selected._id}:${selected.version}`} request={selected} options={data.settlementOptions}
            saving={saving} onConfirm={settlement.confirm} />}
      </section>
    </>}
    </main>
  </div>;
}
