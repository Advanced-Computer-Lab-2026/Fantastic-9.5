import { useState, useEffect, useCallback } from 'react';
import { Navbar } from '../components/Navbar.jsx';
import { BackLink } from '../components/BackLink.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { LoadingState } from '../components/LoadingState.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { ExtraHoursFinancialRecordDetails } from '../components/ExtraHoursFinancialRecordDetails.jsx';
import { useConfirm } from '../hooks/useConfirm.js';
import { useFinancialRecordDetails } from '../hooks/useFinancialRecordDetails.js';
import * as extraHoursApi from '../api/extraHoursApi.js';
import './ExtraHoursFinancePage.css';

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

  // #101 the selected record and its details
  const [selected, setSelected] = useState(null);
  const { detail, loading: detailLoading, error: detailError, refresh: refreshDetail } = useFinancialRecordDetails(selected);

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

  const reloadRecords = useCallback(() => {
    setLoading(true);
    setReloadKey((prev) => prev + 1);
  }, []);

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

  // Only the badge classes that exist in index.css.
  const statusBadge = (s) => {
    const badgeMap = {
      succeeded: 'badge-mint',
      outstanding: 'badge-butter',
      refunded: 'badge-cloud',
      cancelled: 'badge-cloud',
      failed: 'badge-coral',
    };
    return <span className={`badge ${badgeMap[s.toLowerCase()] ?? 'badge-cloud'}`}>{s}</span>;
  };

  const selectRecord = (record) => setSelected({ id: record.id, type: record.type });

  return (
    <div className="page">
      <Navbar />
      <main className="page-main">
        <BackLink href="#home" label="Dashboard" />

        <PageHeader
          badge={<span className="badge badge-butter">Coordinator & Administrator</span>}
          title={<>Extra Hours <span className="coral-text">Finance</span></>}
          subtitle="View transactions, process wallet refunds, cancel deferred charges and export records."
          actions={
            <button type="button" className="btn-primary" onClick={handleExport}>
              Export to CSV
            </button>
          }
        />

        {error && <div className="alert-error" style={{ marginBottom: '16px' }}>{error}</div>}
        {successMessage && <div className="alert-success" style={{ marginBottom: '16px' }}>{successMessage}</div>}

        {/* Filter bar */}
        <div className="card" style={{ padding: '16px', marginBottom: '20px' }}>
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
            <p className="finance-hint">
              {selected
                ? 'The selected record is highlighted. Its full details are below the list.'
                : 'Select a record to see its full details, the request behind it and the reversal audit.'}
            </p>
            <div className="data-table-wrap">
              <table className="data-table">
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
                    const isSelected = selected?.id === r.id;
                    return <tr key={r.id} className={isSelected ? 'finance-row-selected' : undefined}
                      onClick={() => selectRecord(r)}>
                      <td data-label="Reference" className="cell-ref">
                        <button type="button" className="link-button"
                          aria-expanded={isSelected} aria-controls="finance-record-details"
                          onClick={(event) => { event.stopPropagation(); selectRecord(r); }}>
                          {r.reference}
                        </button>
                      </td>
                      <td data-label="Date">
                        {new Date(r.date).toLocaleDateString()}
                      </td>
                      <td data-label="Student">
                        <strong className="cell-nowrap">{r.student.fullName}</strong>
                        <small className="cell-nowrap">ID: {r.student.studentId}</small>
                      </td>
                      <td data-label="Settlement Option" style={{ textTransform: 'capitalize' }}>
                        {r.settlementOption}
                      </td>
                      <td data-label="Amount" className="cell-nowrap" style={{ fontWeight: 600 }}>
                        {r.amountEgp.toFixed(2)} EGP
                      </td>
                      <td data-label="Status">
                        {statusBadge(r.status)}
                      </td>
                      <td data-label="Actions" className="row-actions">
                        <button type="button" className="btn-ghost btn-sm"
                          onClick={(event) => { event.stopPropagation(); selectRecord(r); }}>
                          View details
                        </button>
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
                        {r.reversal && (
                          <span style={{ fontSize: '12px', color: 'var(--muted)' }}>
                            Reversed ({r.reversal.kind})
                          </span>
                        )}
                      </td>
                    </tr>;
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* #101 the details of the selected record */}
        <div id="finance-record-details">
          {selected && <ExtraHoursFinancialRecordDetails
            detail={detail}
            loading={detailLoading}
            error={detailError}
            onRetry={refreshDetail}
            onClose={() => setSelected(null)}
            onRefund={() => handleRefund(detail)}
            onCancelCharge={() => handleCancelCharge(detail)}
          />}
        </div>

        <ConfirmDialog {...dialogProps} />
      </main>
    </div>
  );
}
