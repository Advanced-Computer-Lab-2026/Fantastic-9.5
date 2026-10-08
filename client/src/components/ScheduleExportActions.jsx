import { useState } from 'react';
import { downloadText, scheduleCsv, scheduleFileName } from '../utils/scheduleExport.js';

// #49: print (or save as PDF from the print dialog) and download the processed schedule.
export function ScheduleExportActions({ student, term, schedule }) {
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  function download() {
    setNotice(''); setError('');
    try {
      const fileName = scheduleFileName(student, term);
      downloadText(fileName, scheduleCsv(student, term, schedule));
      setNotice(`Downloaded ${fileName}. Open it with Excel or Google Sheets.`);
    } catch {
      setError('Your browser blocked the download. Allow downloads for this site and try again.');
    }
  }

  return <section className="card template-details schedule-export no-print" aria-label="Download or print">
    <div className="template-section-heading">
      <div>
        <h2>Download or print</h2>
        <p className="template-muted">To save a PDF, choose “Save as PDF” as the printer in the print dialog.</p>
      </div>
      <div className="schedule-export-buttons">
        <button type="button" className="btn-primary" onClick={() => { setNotice(''); setError(''); window.print(); }}>Print / Save as PDF</button>
        <button type="button" className="btn-ghost" onClick={download}>Download (.csv)</button>
      </div>
    </div>
    {notice && <p className="alert-success" role="status">{notice}</p>}
    {error && <p className="alert-error" role="alert">{error}</p>}
  </section>;
}
