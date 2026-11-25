import { useState, useEffect, useCallback, useRef } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ExtraHoursFinancialRecordDetails } from '../components/ExtraHoursFinancialRecordDetails.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { useFinancialRecordDetails } from '../hooks/useFinancialRecordDetails.js';
import * as extraHoursApi from '../api/extraHoursApi.js';
import './ExtraHoursFinancePage.css';

// Only the badge classes that exist in index.css.
const STATUS_BADGE = {
  succeeded: 'badge-mint',
  outstanding: 'badge-butter',
  refunded: 'badge-cloud',
  cancelled: 'badge-cloud',
  failed: 'badge-coral',
};

function StatusBadge({ status }) {
  return <span className={`badge ${STATUS_BADGE[status.toLowerCase()] ?? 'badge-cloud'}`}>{status}</span>;
}

// Why a record page could not be opened, so the reader gets a way forward instead of a
// retry that can never succeed.
function unopenedRecord(status, message) {
  if (status === 404) return {
    title: 'Record not found',
    message: 'This payment or deferred charge no longer exists. It may have been removed since the list was loaded.',
    retry: false,
  };
  if (status === 401 || status === 403) return {
    title: "You can't view this record",
    message: 'Extra-hours financial records are available only to a Coordinator or Administrator.',
    retry: false,
  };
  if (status === 400) return {
    title: 'This record address is not valid',
    message: 'Open the record again from the financial records list.',
    retry: false,
  };
  return { title: "Couldn't open this record", message, retry: true };
}

export function ExtraHoursFinancePage() {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [settlementOption, setSettlementOption] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');

  // #101 a record opens at #extraHoursFinance/<type>/<id>, so it has its own address and
  // the list keeps its filters. The details replace the list; they are not a panel below it.
  const recordRoute = useDetailRoute('extraHoursFinance');
  const detailOpen = Boolean(recordRoute.id);
  const match = /^(payment|deferred)\/([a-f\d]{24})$/i.exec(recordRoute.id);
  const selectedType = match?.[1].toLowerCase() ?? '';
  const selectedId = match?.[2] ?? '';
  const selected = match ? { type: selectedType, id: selectedId } : null;
  const { detail, loading: detailLoading, error: detailError, status: detailStatus, refresh: refreshDetail } =
    useFinancialRecordDetails(selected);

  const main = useRef(null);
  const listScroll = useRef(0);
  const [returnFocusId, setReturnFocusId] = useState('');
  const focusOnReturn = useCallback((button) => { button?.focus(); }, []);

  const { confirm, dialogProps } = useConfirm();

  useEffect(() => {
    let isMounted = true;
    extraHoursApi.getFinancialRecordsApi({
      search,
      settlementOption,
      status,
      fromDate,
      toDate,
    })
      .then((data) => {
        if (isMounted) {
          setRecords(data);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || 'Failed to load financial records.');
          setLoading(false);
        }
      });

    return () => { isMounted = false; };
  }, [search, settlementOption, status, fromDate, toDate, reloadKey]);

  // Returning from a record puts the reader back where the list was on screen.
  useEffect(() => {
    if (recordRoute.id) return;
    const top = listScroll.current;
    if (!top) return;
    listScroll.current = 0;
    const frame = requestAnimationFrame(() => window.scrollTo({ top }));
    return () => cancelAnimationFrame(frame);
  }, [recordRoute.id]);

  const reloadRecords = useCallback(() => {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  }, []);

  const clearFilters = () => {
    setSearch('');
    setSettlementOption('');
    setStatus('');
    setFromDate('');
    setToDate('');
  };
  const hasFilters = Boolean(search || settlementOption || status || fromDate || toDate);

  const handleExport = async () => {
    try {
      setError('');
      await extraHoursApi.exportFinancialRecordsCsvApi({
        search,
        settlementOption,
        status,
        fromDate,
        toDate,
      });
      setSuccessMessage('Financial records exported to CSV successfully.');
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setError(err.message || 'Failed to export CSV file.');
    }
  };

  // The list row carries `requestId`, the detail view carries `request.id`; both
  // point at the same extra-hours request.
  const requestIdOf = (record) => record.requestId ?? record.request?.id;

  const handleRefund = async (record) => {
    const confirmed = await confirm({
      title: 'Refund Extra-Hours Payment',
      message: `Are you sure you want to refund ${record.amountEgp} EGP to student ${record.student.fullName} (${record.student.studentId})? The amount will be credited to their wallet, and approved extra hours and schedule additions will be revoked.`,
      confirmLabel: 'Confirm Wallet Refund',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      setError('');
      await extraHoursApi.refundOrCancelFinancialRecordApi(requestIdOf(record), {
        reason: 'Refunded by administrator/coordinator',
      });
      setSuccessMessage(`Refund of ${record.amountEgp} EGP successfully credited to student's wallet.`);
      reloadRecords();
      refreshDetail();
    } catch (err) {
      setError(err.message || 'Failed to refund charge.');
    }
  };

  const handleCancelCharge = async (record) => {
    const confirmed = await confirm({
      title: 'Cancel Deferred Charge',
      message: `Are you sure you want to cancel the deferred charge of ${record.amountEgp} EGP for student ${record.student.fullName} (${record.student.studentId})? The charge will be removed from their next installment, and approved extra hours and schedule additions will be revoked.`,
      confirmLabel: 'Confirm Charge Cancellation',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      setError('');
      await extraHoursApi.refundOrCancelFinancialRecordApi(requestIdOf(record), {
        reason: 'Cancelled by administrator/coordinator',
      });
      setSuccessMessage(`Deferred charge of ${record.amountEgp} EGP successfully cancelled.`);
      reloadRecords();
      refreshDetail();
    } catch (err) {
      setError(err.message || 'Failed to cancel deferred charge.');
    }
  };

  const openRecord = (record) => {
    listScroll.current = window.scrollY;
    setReturnFocusId('');
    recordRoute.open(record.type, record.id);
    main.current?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  };

  const closeRecord = () => {
    setReturnFocusId(`${selectedType}:${selectedId}`);
    recordRoute.close();
  };

  const unopened = detailOpen && !selected
    ? unopenedRecord(400, 'Open the record again from the financial records list.')
    : detailOpen && !detail && !detailLoading
      ? unopenedRecord(detailStatus, detailError)
      : null;

  return (
    <div className="page">
      <Navbar />
      <main className="page-main" ref={main} tabIndex={-1}>
        {detailOpen ? <BackLink label="records" onClick={closeRecord} /> : <BackLink />}

        <PageHeader title={<>Extra hours <span className="coral-text">finance</span></>} />

        {error && <div className="alert-error finance-alert">{error}</div>}
        {successMessage && <div className="alert-success finance-alert">{successMessage}</div>}

        {detailOpen ? (
          detail ? (
            <ExtraHoursFinancialRecordDetails
              detail={detail}
              onRefund={() => handleRefund(detail)}
              onCancelCharge={() => handleCancelCharge(detail)}
            />
          ) : detailLoading ? (
            <LoadingState label="Loading the record details…" rows={4} />
          ) : (
            <EmptyState
              title={unopened.title}
              action={<div className="finance-detail-actions">
                {unopened.retry && <button type="button" className="btn-primary" onClick={refreshDetail}>Try again</button>}
                <button type="button" className={unopened.retry ? 'btn-ghost' : 'btn-primary'} onClick={closeRecord}>
                  Back to financial records
                </button>
              </div>}
            >
              {unopened.message}
            </EmptyState>
          )
        ) : (
          <>
            {/* Filter bar */}
            <div className="card finance-filter-card">
              <div className="finance-filters">
                <div className="form-group">
                  <label htmlFor="search" className="form-label">Search</label>
                  <input
                    id="search"
                    type="text"
                    className="form-input"
                    placeholder="Student ID, name, ref..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="settlementOption" className="form-label">Settlement Option</label>
                  <select
                    id="settlementOption"
                    className="form-input"
                    value={settlementOption}
                    onChange={(e) => setSettlementOption(e.target.value)}
                  >
                    <option value="">All options</option>
                    <option value="wallet">Wallet</option>
                    <option value="gateway">Payment Gateway</option>
                    <option value="deferred">Deferred Installment</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="status" className="form-label">Status</label>
                  <select
                    id="status"
                    className="form-input"
                    value={status}
                    onChange={(e) => setStatus(e.target.value)}
                  >
                    <option value="">All statuses</option>
                    <option value="succeeded">Succeeded / Paid</option>
                    <option value="outstanding">Outstanding</option>
                    <option value="refunded">Refunded</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className="form-group">
                  <label htmlFor="fromDate" className="form-label">From Date</label>
                  <input
                    id="fromDate"
                    type="date"
                    className="form-input"
                    value={fromDate}
                    onChange={(e) => setFromDate(e.target.value)}
                  />
                </div>

                <div className="form-group">
                  <label htmlFor="toDate" className="form-label">To Date</label>
                  <input
                    id="toDate"
                    type="date"
                    className="form-input"
                    value={toDate}
                    onChange={(e) => setToDate(e.target.value)}
                  />
                </div>
              </div>
              {hasFilters && (
                <button type="button" className="btn-ghost finance-clear" onClick={clearFilters}>
                  Clear filters
                </button>
              )}
            </div>

            {/* Data Table */}
            {loading ? (
              <LoadingState label="Loading financial records…" rows={5} />
            ) : records.length === 0 ? (
              <EmptyState title="No financial records found">
                No extra credit hours payments or deferred charges match your filter criteria.
              </EmptyState>
            ) : (
              <>
                {/* Table actions sit above the table, on the right. */}
                <div className="finance-table-toolbar">
                  <button type="button" className="btn-primary btn-sm" onClick={handleExport}>Export to CSV</button>
                </div>
                <div className="data-table-wrap">
                  <table className="data-table finance-table">
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>Date</th>
                        <th>Student</th>
                        <th>Settlement Option</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th className="row-actions">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {records.map((r) => {
                        const rowKey = `${r.type}:${r.id}`;
                        return <tr key={r.id} className="clickable-row" onClick={() => openRecord(r)}>
                          <td data-label="Reference" className="cell-ref">
                            <a href={`#extraHoursFinance/${encodeURIComponent(r.type)}/${encodeURIComponent(r.id)}`} className="link-button"
                              ref={returnFocusId === rowKey ? focusOnReturn : null}
                              onClick={(event) => {
                                event.stopPropagation();
                                if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
                                event.preventDefault();
                                openRecord(r);
                              }}>
                              {r.reference}
                            </a>
                          </td>
                          <td data-label="Date">
                            {new Date(r.date).toLocaleDateString()}
                          </td>
                          <td data-label="Student">
                            <span><strong className="cell-nowrap">{r.student.fullName}</strong>
                              <small className="cell-nowrap">ID: {r.student.studentId}</small></span>
                          </td>
                          <td data-label="Settlement Option" className="text-capitalize">
                            {r.settlementOption}
                          </td>
                          <td data-label="Amount" className="cell-nowrap finance-amount">
                            {r.amountEgp.toFixed(2)} EGP
                          </td>
                          <td data-label="Status">
                            <StatusBadge status={r.status} />
                          </td>
                          <td data-label="Actions" className="row-actions">
                            {r.canRefund && (
                              <button
                                type="button"
                                className="btn-danger btn-sm"
                                onClick={(event) => { event.stopPropagation(); handleRefund(r); }}
                              >
                                Refund to Wallet
                              </button>
                            )}
                            {r.canCancel && (
                              <button
                                type="button"
                                className="btn-ghost btn-sm"
                                onClick={(event) => { event.stopPropagation(); handleCancelCharge(r); }}
                              >
                                Cancel Charge
                              </button>
                            )}
                          </td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
          </>
        )}

        <ConfirmDialog {...dialogProps} />
      </main>
    </div>
  );
}
