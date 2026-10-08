import { resultLabels, sittingLabels } from './academicLabels.js';

// Canvas preserves browser font support, including Unicode names and grades.
// ponytail: PDF pages are images; use a PDF library if searchable text is required.
function imagePdf(pages) {
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let length = 0;
  function append(value) {
    const bytes = typeof value === 'string' ? encoder.encode(value) : value;
    chunks.push(bytes); length += bytes.length;
  }
  function object(id, body) {
    offsets[id] = length; append(`${id} 0 obj\n${body}\nendobj\n`);
  }
  append('%PDF-1.4\n');
  object(1, '<< /Type /Catalog /Pages 2 0 R >>');
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`);
  pages.forEach((page, index) => {
    const id = 3 + index * 3;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /XObject << /PageImage ${id + 1} 0 R >> >> /Contents ${id + 2} 0 R >>`);
    offsets[id + 1] = length;
    append(`${id + 1} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.bytes.length} >>\nstream\n`);
    append(page.bytes); append('\nendstream\nendobj\n');
    const content = 'q 595 0 0 842 0 0 cm /PageImage Do Q';
    object(id + 2, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  });
  const xref = length;
  append(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  offsets.slice(1).forEach((offset) => append(`${String(offset).padStart(10, '0')} 00000 n \n`));
  append(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

export async function createTranscriptPdf(transcript) {
  await document.fonts.ready;
  const styles = getComputedStyle(document.documentElement);
  const ink = styles.getPropertyValue('--navy').trim();
  const paper = styles.getPropertyValue('--snow').trim();
  const line = styles.getPropertyValue('--stone').trim();
  const font = styles.getPropertyValue('--font-ui').trim();
  const pages = [];
  let canvas, context, y;
  let sitting = '';

  function text(value, x, top, size = 10, weight = 400) {
    context.fillStyle = ink; context.font = `${weight} ${size}px ${font}`;
    context.fillText(String(value), x, top);
  }
  function wrap(value, width) {
    context.font = `400 10px ${font}`;
    const lines = []; let current = '';
    // Prefer word boundaries and still wrap unusually long unbroken codes.
    for (const character of String(value)) {
      if (character === '\n' || (current && context.measureText(current + character).width > width)) {
        const space = character === '\n' ? -1 : current.lastIndexOf(' ');
        lines.push(space > 0 ? current.slice(0, space) : current);
        current = character === '\n' ? '' : `${space > 0 ? current.slice(space + 1) : ''}${character}`.trimStart();
      } else current += character;
    }
    return [...lines, current];
  }
  function finishPage() {
    if (!canvas) return;
    text(`${transcript.academicYear} · Page ${pages.length + 1}`, 40, 812, 9);
    const binary = atob(canvas.toDataURL('image/jpeg', 0.95).split(',')[1]);
    pages.push({ width: canvas.width, height: canvas.height, bytes: Uint8Array.from(binary, (char) => char.charCodeAt(0)) });
  }
  function newPage() {
    finishPage();
    canvas = document.createElement('canvas'); canvas.width = 1785; canvas.height = 2526;
    context = canvas.getContext('2d');
    if (!context) throw new Error('Your browser could not create a PDF. Try another browser.');
    context.scale(3, 3); context.fillStyle = paper; context.fillRect(0, 0, 595, 842);
    text('GUC University Scheduling System', 40, 40, 12, 600);
    text(`Academic transcript · ${transcript.academicYear}`, 40, 70, 20, 600);
    y = 96;
    for (const value of [transcript.student.fullName, `Student ID: ${transcript.student.studentId}`, transcript.student.email]) {
      for (const row of wrap(value, 515)) { text(row, 40, y); y += 15; }
    }
    y += 12;
  }
  function heading() {
    text(sittingLabels[sitting], 40, y, 14, 600); y += 26;
    ['Course', 'Credit hours', 'Result', 'Grade'].forEach((label, i) => text(label, [40, 320, 398, 485][i], y, 9, 600));
    y += 18;
  }
  newPage();
  const student = transcript.student;
  for (const value of [
    `Faculty / major: ${student.faculty} / ${student.major} · Semester: ${student.currentSemester} · GPA: ${student.gpa ?? 'Not recorded'}`,
    `Advisor: ${student.assignedAdvisor ? `${student.assignedAdvisor.fullName} · ${student.assignedAdvisor.email}` : 'No advisor assigned yet'}`,
  ]) {
    for (const row of wrap(value, 515)) {
      if (y > 750) newPage();
      text(row, 40, y); y += 15;
    }
  }
  for (const group of transcript.sittings) {
    sitting = group.sitting;
    y += 22;
    if (y > 704) newPage();
    heading();
    for (const result of group.results) {
      const cells = [wrap(`${result.course.code}\n${result.course.name}`, 266),
        wrap(result.course.creditHours ?? 'Unavailable', 64), wrap(resultLabels[result.status], 73),
        wrap(result.grade ?? (result.status === 'current' ? 'Pending' : 'Not recorded'), 70)];
      const rows = Math.max(...cells.map((cell) => cell.length));
      // Keep ordinary course rows together; exceptionally long rows continue safely.
      if (y + rows * 15 + 12 > 780 && rows * 15 < 550) { newPage(); heading(); }
      for (let index = 0; index < rows; index += 1) {
        if (y > 770) { newPage(); heading(); }
        cells.forEach((cell, column) => { if (cell[index]) text(cell[index], [40, 320, 398, 485][column], y); });
        y += 15;
      }
      context.strokeStyle = line; context.lineWidth = 0.5;
      context.beginPath(); context.moveTo(40, y); context.lineTo(555, y); context.stroke();
      y += 12;
    }
  }
  finishPage();
  return imagePdf(pages);
}

export function saveTranscriptPdf(pdf, transcript) {
  const url = URL.createObjectURL(pdf);
  const link = document.createElement('a'); link.href = url;
  link.download = `transcript-${transcript.student.studentId}-${transcript.academicYear.replace('/', '-')}.pdf`;
  document.body.append(link); link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
