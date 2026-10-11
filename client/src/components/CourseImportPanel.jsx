import './CourseImportPanel.css';

const REQUIRED_COLUMNS = ['code', 'name', 'creditHours', 'type', 'faculty', 'recommendedSemester', 'offeringSeason', 'prerequisites'];

function formatSize(bytes) {
  return bytes < 1024 ? `${bytes} B` : `${(bytes / 1024).toFixed(1)} KB`;
}

// Bulk CSV import of catalogue courses.
export function CourseImportPanel({ file, importing, onFile, onImport }) {
  return (
    <section className="card admin-form-card">
      <h2>Bulk CSV import</h2>
      <p className="admin-help">
        Your file needs these columns. The server validates every row before importing any records.
      </p>
      <ul className="course-import-columns" aria-label="Required CSV columns">
        {REQUIRED_COLUMNS.map((column) => <li key={column}>{column}</li>)}
      </ul>
      <div className="course-import-drop">
        <input key={file ? 'chosen' : 'empty'} id="course-import-file" className="course-import-input" type="file"
          accept=".csv,text/csv" onChange={(event) => onFile(event.target.files?.[0] || null)} />
        <label htmlFor="course-import-file" className="btn-ghost course-import-picker">
          {file ? 'Choose a different file' : 'Choose CSV file'}
        </label>
        <div className="course-import-file" aria-live="polite">
          {file ? (
            <>
              <strong>{file.name}</strong>
              <span>{formatSize(file.size)}</span>
            </>
          ) : <span>No file selected. Only .csv files are accepted.</span>}
        </div>
        <div className="course-import-actions">
          {file && !importing && <button type="button" className="btn-ghost" onClick={() => onFile(null)}>Remove</button>}
          <button type="button" className="btn-primary" disabled={!file || importing} onClick={onImport}>
            {importing ? 'Validating...' : 'Validate & import'}
          </button>
        </div>
      </div>
    </section>
  );
}
