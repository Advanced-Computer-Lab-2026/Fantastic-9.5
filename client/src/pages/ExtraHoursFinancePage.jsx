import { useState, useEffect, useCallback, useRef } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { FilterBar } from '../components/FilterBar.jsx';
import { ExtraHoursFinancialRecordDetails } from '../components/ExtraHoursFinancialRecordDetails.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useDetailRoute } from '../hooks/useDetailRoute.js';
import { useDebouncedValue } from '../hooks/useDebouncedValue.js';
import { useFinancialRecordDetails } from '../hooks/useFinancialRecordDetails.js';
import * as extraHoursApi from '../api/extraHoursApi.js';
import { formatEgp } from '../utils/extraHoursRequestFormat.js';
import './ExtraHoursFinancePage.css';

// Only the badge classes that exist in index.css.
const STATUS_BADGE = {
  succeeded: 'badge-mint',
  outstanding: 'badge-butter',
  refunded: 'badge-cloud',
  cancelled: 'badge-cloud',
  failed: 'badge-coral',
};

const SETTLEMENT_OPTIONS = [
  { value: 'wallet', label: 'Wallet' },
  { value: 'gateway', label: 'Payment gateway' },
  { value: 'deferred', label: 'Next installment' },
];
const STATUS_OPTIONS = [
  { value: 'succeeded', label: 'Succeeded / Paid' },
  { value: 'outstanding', label: 'Outstanding' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'cancelled', label: 'Cancelled' },
];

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
  // A filter change keeps the current rows on screen, dimmed, until the new ones
  // arrive, so the list changes once instead of silently swapping a moment later.
  const [loadedKey, setLoadedKey] = useState('');
  const [error, setError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [settlementOption, setSettlementOption] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  // Typing searches once the reader pauses, not on every keystroke.
  const searchQuery = useDebouncedValue(search.trim());
  const filtersKey = JSON.stringify([searchQuery, settlementOption, status, fromDate, toDate, reloadKey]);
  const refreshing = !loading && loadedKey !== filtersKey;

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
      search: searchQuery,
      settlementOption,
      status,
      fromDate,
      toDate,
    })
      .then((data) => {
        if (isMounted) {
          setRecords(data);
          setError('');
          setLoading(false);
          setLoadedKey(filtersKey);
        }
      })
      .catch((err) => {
        if (isMounted) {
          setError(err.message || 'Failed to load financial records.');
          setLoading(false);
          setLoadedKey(filtersKey);
        }
      });

    return () => { isMounted = false; };
  }, [filtersKey, searchQuery, settlementOption, status, fromDate, toDate]);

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

  const handleExport = async () => {
    try {
      setError('');
      await extraHoursApi.exportFinancialRecordsCsvApi({
        search: searchQuery,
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

  const handleRefund = async (record) => {
    const confirmed = await confirm({
      title: 'Refund this payment?',
      message: `${formatEgp(record.amountEgp)} goes back to ${record.student.fullName}'s wallet (${record.student.studentId}). The approved extra hours and their schedule additions are removed.`,
      confirmLabel: 'Refund to wallet', cancelLabel: 'Keep payment',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      setError('');
      await extraHoursApi.refundOrCancelFinancialRecordApi(record.request.id, {
        recordId: record.id,
        reason: 'Refunded by administrator/coordinator',
      });
      setSuccessMessage(`${formatEgp(record.amountEgp)} refunded to the student's wallet.`);
      reloadRecords();
      refreshDetail();
    } catch (err) {
      setError(err.message || 'Failed to refund charge.');
    }
  };

  const handleCancelCharge = async (record) => {
    const confirmed = await confirm({
      title: 'Cancel this deferred charge?',
      message: `The ${formatEgp(record.amountEgp)} charge is removed from ${record.student.fullName}'s next installment (${record.student.studentId}). The approved extra hours and their schedule additions are removed.`,
      confirmLabel: 'Cancel charge', cancelLabel: 'Keep charge',
      destructive: true,
    });
    if (!confirmed) return;

    try {
      setError('');
      await extraHoursApi.refundOrCancelFinancialRecordApi(record.request.id, {
        recordId: record.id,
        reason: 'Cancelled by administrator/coordinator',
      });
      setSuccessMessage(`Deferred charge of ${formatEgp(record.amountEgp)} cancelled.`);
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
            <FilterBar label="Search and filter financial records" onClearAll={clearFilters}
              summary={loading ? 'Loading records…' : `${records.length} ${records.length === 1 ? 'record' : 'records'}`}
              search={{ value: search, onChange: setSearch, label: 'Search financial records',
                placeholder: 'Student ID, name or reference' }}
              filters={[
                { key: 'settlementOption', label: 'Settlement option', allLabel: 'All options',
                  value: settlementOption, onChange: setSettlementOption, options: SETTLEMENT_OPTIONS },
                { key: 'status', label: 'Status', allLabel: 'All statuses',
                  value: status, onChange: setStatus, options: STATUS_OPTIONS },
                { key: 'date', label: 'Date', type: 'dateRange', from: fromDate, to: toDate,
                  onChange: ({ from, to }) => { setFromDate(from); setToDate(to); } },
              ]}
              actions={records.length > 0 && (
                <button type="button" className="btn-primary" onClick={handleExport}>Export to CSV</button>
              )} />

            <div className={refreshing ? 'finance-results is-refreshing' : 'finance-results'} aria-busy={refreshing}>
            {loading ? (
              <LoadingState label="Loading financial records…" rows={5} />
            ) : records.length === 0 ? (
              <EmptyState title="No financial records found">
                No extra credit hours payments or deferred charges match your filter criteria.
              </EmptyState>
            ) : (
              <>
                <div className="data-table-wrap">
                  <table className="data-table finance-table">
                    <thead>
                      <tr>
                        <th>Reference</th>
                        <th>Date</th>
                        <th>Student</th>
                        <th className="finance-settlement">Settlement option</th>
                        <th className="cell-num">Amount</th>
                        <th>Status</th>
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
                          <td data-label="Settlement Option" className="text-capitalize finance-settlement">
                            {r.settlementOption}
                          </td>
                          <td data-label="Amount" className="cell-num finance-amount">
                            {formatEgp(r.amountEgp)}
                          </td>
                          <td data-label="Status">
                            <StatusBadge status={r.status} />
                          </td>
                        </tr>;
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            </div>
          </>
        )}

        <ConfirmDialog {...dialogProps} />
      </main>
    </div>
  );
}
