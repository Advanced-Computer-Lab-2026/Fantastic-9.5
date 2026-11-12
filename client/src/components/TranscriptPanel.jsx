import { LoadingState } from './LoadingState.jsx';
import { useTranscript } from '../hooks/useTranscript.js';
import { resultLabels, sittingLabels } from '../utils/academicLabels.js';

export function TranscriptPanel({ studentId, academicYears, academicYear, onYearChange }) {
  const { data, loading, error, retry, download, downloading, downloadError, notice } = useTranscript(studentId, academicYear);
  return <section className="card academic-section" aria-labelledby="transcript-heading">
    <div className="academic-section-heading"><div><h2 id="transcript-heading">Yearly transcript</h2>
      <p className="academic-muted">All recorded results, including makeup sittings.</p></div>
      <button type="button" className="btn-primary" onClick={download} disabled={!data || loading || downloading}>
        {downloading ? 'Creating PDF…' : 'Download PDF'}</button></div>
    {!academicYears.length ? <p className="academic-empty">No attended academic years are recorded yet.</p> : <>
      <label className="academic-year"><span className="form-label">Attended academic year</span>
        <select className="form-input" value={academicYear} disabled={downloading} onChange={(event) => onYearChange(event.target.value)}>
          {academicYears.map((year) => <option key={year} value={year}>{year}</option>)}
        </select></label>
      {loading && <LoadingState label="Loading transcript…" rows={2} />}
      {error && <div role="alert"><p className="alert-error">{error}</p>
        <button type="button" className="btn-ghost" onClick={retry}>Retry transcript</button></div>}
      {downloadError && <p className="alert-error" role="alert">{downloadError} Try downloading again.</p>}
      {notice && <p className="academic-muted" role="status">{notice}</p>}
      {data && <div className="transcript-results"><p className="academic-muted">{data.student.fullName} · {data.student.studentId} · {data.academicYear}</p>
        {data.sittings.map((group) => <section className="transcript-sitting" key={group.sitting} aria-label={`${sittingLabels[group.sitting]} results`}>
          <h3>{sittingLabels[group.sitting]}</h3>
          <div className="academic-table-scroll" tabIndex={0} role="region" aria-label={`${sittingLabels[group.sitting]} transcript`}>
            <table className="academic-table"><thead><tr><th scope="col">Course</th><th scope="col">Credit hours</th><th scope="col">Result</th><th scope="col">Grade</th></tr></thead>
              <tbody>{group.results.map((result) => <tr key={result.id}><td><strong>{result.course.code}</strong><span>{result.course.name}</span></td>
                <td className="academic-number" data-label="Credit hours">{result.course.creditHours ?? 'Unavailable'}</td>
                <td data-label="Result"><span className={`badge ${result.status === 'passed' ? 'badge-mint' : 'badge-cloud'}`}>{resultLabels[result.status]}</span></td>
                <td data-label="Grade">{result.grade ?? (result.status === 'current' ? 'Pending' : 'Not recorded')}</td></tr>)}</tbody>
            </table></div>
        </section>)}</div>}
    </>}
  </section>;
}
