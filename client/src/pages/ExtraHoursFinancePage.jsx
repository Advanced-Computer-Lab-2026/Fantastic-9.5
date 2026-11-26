import { useState, useEffect, useCallback, useMemo } from 'react';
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
import { isTextSelected } from '../utils/textSelection.js';
import './ExtraHoursFinancePage.css';

export function ExtraHoursFinancePage() {
  const [recordsState, setRecordsState] = useState({ requestKey: '', records: [], error: '' });
  const [successMessage, setSuccessMessage] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  // Filters
  const [search, setSearch] = useState('');
  const [settlementOption, setSettlementOption] = useState('');
  const [status, setStatus] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const filters = useMemo(() => ({ search, settlementOption, status, fromDate, toDate }),
    [search, settlementOption, status, fromDate, toDate]);
  const requestKey = JSON.stringify({ ...filters, reloadKey });
  const loading = recordsState.requestKey !== requestKey;
  const records = loading ? [] : recordsState.records;
  const error = loading ? '' : recordsState.error;

  // #101 the selected record opens at #extraHoursFinance/<type>/<id>; the filters stay as they were.
  const recordRoute = useDetailRoute('extraHoursFinance');
  const [selectedType = '', selectedId = ''] = recordRoute.id.split('/');
  const selected = recordRoute.id ? { type: selectedType, id: selectedId } : null;
  const { detail, loading: detailLoading, error: detailError, refresh: refreshDetail } = useFinancialRecordDetails(selected);

  const { confirm, dialogProps } = useConfirm();

  useEffect(() => {
    let isMounted = true;
    extraHoursApi.getFinancialRecordsApi(filters)
      .then((data) => {
        if (isMounted) {
          setRecordsState({ requestKey, records: data, error: '' });
        }
      })
      .catch((err) => {
        if (isMounted) {
          setRecordsState({
            requestKey,
            records: [],
            error: err.message || 'Failed to load financial records.',
          });
        }
      });

    return () => { isMounted = false; };
  }, [filters, requestKey]);

  const reloadRecords = useCallback(() => {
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
      await extraHoursApi.exportFinancialRecordsCsvApi({
        ...filters,
      });
      setSuccessMessage('Financial records exported to CSV successfully.');
      setTimeout(() => setSuccessMessage(''), 4000);
    } catch (err) {
      setRecordsState((current) => ({ ...current, error: err.message || 'Failed to export CSV file.' }));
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
      await extraHoursApi.refundOrCancelFinancialRecordApi(requestIdOf(record), {
        reason: 'Refunded by administrator/coordinator',
      });
      setSuccessMessage(`Refund of ${record.amountEgp} EGP successfully credited to student's wallet.`);
      reloadRecords();
      refreshDetail();
    } catch (err) {
      setRecordsState((current) => ({ ...current, error: err.message || 'Failed to refund charge.' }));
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
      await extraHoursApi.refundOrCancelFinancialRecordApi(requestIdOf(record), {
        reason: 'Cancelled by administrator/coordinator',
      });
      setSuccessMessage(`Deferred charge of ${record.amountEgp} EGP successfully cancelled.`);
      reloadRecords();
      refreshDetail();
    } catch (err) {
      setRecordsState((current) => ({ ...current, error: err.message || 'Failed to cancel deferred charge.' }));
    }
  };

  // Only the badge classes that exist in index.css.
  const statusBadge = (s) => {
    const badgeMap = {
      succeeded: 'badge-mint',
      outstanding: 'badge-butter',
      refunded: 'badge-cloud',
      cancelled: 'badge-cloud',
      failed: 'badge-coral',
      pending: 'badge-butter',
    };
    return <span className={`badge ${badgeMap[s.toLowerCase()] ?? 'badge-cloud'}`}>{s}</span>;
  };

  const selectRecord = (record) => recordRoute.open(record.type, record.id);

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        {selected ? <BackLink label="records" onClick={recordRoute.close} /> : <BackLink />}

        <PageHeader title={<>Extra hours <span className="coral-text">finance</span></>} />

        {error && <div className="alert-error finance-alert" role="alert">{error}</div>}
        {successMessage && <div className="alert-success finance-alert" role="status">{successMessage}</div>}

        {!selected && <>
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
                <option value="pending">Pending</option>
                <option value="succeeded">Succeeded / Paid</option>
                <option value="failed">Failed</option>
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
                max={toDate || undefined}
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
                min={fromDate || undefined}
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
                    <th scope="col">Reference</th>
                    <th scope="col">Date</th>
                    <th scope="col">Student</th>
                    <th scope="col">Settlement Option</th>
                    <th scope="col">Amount</th>
                    <th scope="col">Status</th>
                    <th scope="col" className="row-actions">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((r) => {
                    return <tr key={r.id} className="clickable-row"
                      onClick={() => { if (!isTextSelected()) selectRecord(r); }}>
                      <td className="cell-ref">
                        <a className="link-button" href={`#extraHoursFinance/${r.type}/${r.id}`}
                          onClick={(event) => {
                            event.stopPropagation();
                            if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey && !event.altKey) {
                              event.preventDefault();
                              if (!isTextSelected()) selectRecord(r);
                            }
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
                        {statusBadge(r.status)}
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
                            className="btn-danger btn-sm"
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

        </>}

        {/* #101 the details of the selected record, on its own address */}
        {selected && <div id="finance-record-details" className="finance-record-details">
          <ExtraHoursFinancialRecordDetails
            detail={detail}
            loading={detailLoading}
            error={detailError}
            onRetry={refreshDetail}
            onRefund={() => handleRefund(detail)}
            onCancelCharge={() => handleCancelCharge(detail)}
          />
        </div>}

        <ConfirmDialog {...dialogProps} />
      </main>
    </div>
  );
}
