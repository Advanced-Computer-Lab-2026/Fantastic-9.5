// Bulk CSV import of catalogue courses.
export function CourseImportPanel({ file, importing, onFile, onImport }) {
  return (
    <section className="card admin-form-card">
      <h2>Bulk CSV import</h2>
      <p className="admin-help">
        Required columns: code, name, creditHours, type, faculty, recommendedSemester, offeringSeason, prerequisites.
        The server validates every row before importing any records.
      </p>
      <div className="import-row">
        <input type="file" accept=".csv,text/csv" aria-label="CSV file" onChange={(e) => onFile(e.target.files?.[0] || null)} />
        <button type="button" className="btn-primary" disabled={!file || importing} onClick={onImport}>
          {importing ? 'Validating...' : 'Validate & import'}
        </button>
      </div>
    </section>
  );
}
