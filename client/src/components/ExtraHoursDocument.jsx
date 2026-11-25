import { useExtraHoursDocument } from '../hooks/useExtraHoursDocument.js';
import { IconButton } from './IconButton.jsx';
import { getExtraHoursDocumentContent } from '../utils/extraHoursDocument.js';
import { LoadingState } from './LoadingState.jsx';

export function ExtraHoursDocument({ requestId, expectedReference }) {
  const { record, loading, downloading, error, reload, save } = useExtraHoursDocument(requestId, expectedReference);
  if (loading) return <LoadingState label="Loading settlement document…" />;
  if (!record) return error ? <div className="alert-error" role="alert">
    <p>{error}</p><IconButton icon="refresh" label="Reload document" onClick={reload} />
  </div> : <p role="status">The settlement document is no longer available.</p>;
  const { title, rows } = getExtraHoursDocumentContent(record);
  return <section className="extra-hours-document" aria-label={title}>
    <h3>{title}</h3>
    <dl>{rows.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>
    {error && <p className="alert-error" role="alert">{error}</p>}
    <div className="form-actions">
      <button type="button" className="btn-ghost" disabled={downloading} onClick={save}>
        {downloading ? 'Preparing PDF…' : 'Download PDF'}
      </button>
    </div>
  </section>;
}
