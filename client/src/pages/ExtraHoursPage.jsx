import { useState } from 'react';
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
import { useExtraHoursSettlement } from '../hooks/useExtraHoursSettlement.js';
import './ExtraHoursPage.css';

const sections = [{ id: 'requests', label: 'Approved requests' }, { id: 'history', label: 'Payment history' }];

export function ExtraHoursPage({ initialRequestId = '' }) {
  const settlement = useExtraHoursSettlement();
  const { data, loading, error, saving, saveError, reload } = settlement;
  const [selectedId, setSelectedId] = useState(initialRequestId);
  const [section, setSection] = useState('requests');
  const requests = data?.requests ?? [];
  const selected = requests.find((item) => item._id === selectedId) ?? requests[0];
  const money = (amount) => new Intl.NumberFormat(undefined, { style: 'currency', currency: data.currency })
    .format(amount / data.minorUnitFactor);
  return <div className="page"><Navbar /><main className="page-main">
    <BackLink />
    <PageHeader
      title={<>Extra-hours <span className="coral-text">settlement</span></>}
      actions={section === 'requests' && <IconButton icon="refresh" label="Reload requests" busy={loading} disabled={saving} onClick={reload} />} />
    <SectionTabs tabs={sections} active={section} onChange={setSection} label="Extra-hours sections" />
    {section === 'history' ? <ExtraHoursPaymentHistory />
      : loading ? <LoadingState label="Loading approved requests…" /> : error ? <section className="card">
      <p className="alert-error" role="alert">{error}</p><button type="button" className="btn-primary" onClick={reload}>Try again</button>
    </section> : data && !requests.length ? <section className="card"><EmptyState title="No approved extra-hours requests"
      action={<button type="button" className="btn-ghost" onClick={reload}>Check again</button>}>
      A Coordinator-approved request will appear here. Contact your Advisor if you are expecting one.
    </EmptyState></section> : selected && <>
      {saveError && <p className="alert-error" role="alert">{saveError} Use Reload requests to review the saved choice before trying again.</p>}
      <section className="card extra-hours-details" aria-labelledby="extra-hours-request-heading">
        <h2 id="extra-hours-request-heading">Approved request</h2>
        <label className="form-group"><span className="form-label">Academic term and request</span>
          <select className="form-input" disabled={saving} value={selected._id} onChange={(event) => {
            setSelectedId(event.target.value); settlement.clearFeedback();
          }}>
            {requests.map((item) => <option key={item._id} value={item._id}>
              {item.term ? `${item.term.season} ${item.term.academicYear}` : 'Unavailable term'} · {money(item.totalAmount)}
              {item.decidedAt ? ` · Approved ${new Date(item.decidedAt).toLocaleDateString()}` : ''}
            </option>)}
          </select>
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
  </main></div>;
}
