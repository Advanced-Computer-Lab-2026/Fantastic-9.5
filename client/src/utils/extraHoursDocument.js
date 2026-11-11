import { canvasPdfPage, downloadPdf, imagePdf } from './imagePdf.js';

const campusTime = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeStyle: 'short', timeZone: 'Africa/Cairo' });
const calendarDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'long', timeZone: 'UTC' });

export function getExtraHoursDocumentContent(record) {
  const { requestId, amount, currency, minorUnitFactor, reference } = record;
  const formattedAmount = new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount / minorUnitFactor);
  if (record.kind === 'paymentReceipt') {
    return {
      title: 'Payment receipt', filename: `extra-hours-receipt-${requestId}.pdf`,
      rows: [
        ['Amount paid', formattedAmount],
        ['Payment method', record.method === 'wallet' ? 'University wallet' : 'Stripe sandbox (test payment)'],
        ['Transaction reference', reference],
        ['Payment date', campusTime.format(new Date(record.completedAt))],
        ['Extra-hours request', requestId],
      ],
    };
  }
  return {
    title: 'Deferred-payment confirmation', filename: `extra-hours-installment-${requestId}.pdf`,
    rows: [
      ['Amount due', formattedAmount],
      ['Related installment', record.installment.label],
      ['Installment due date', calendarDate.format(new Date(`${record.installment.dueDate}T00:00:00Z`))],
      ['Confirmation date', campusTime.format(new Date(record.confirmedAt))],
      ['Confirmation reference', reference],
      ['Extra-hours request', requestId],
    ],
  };
}

export async function createExtraHoursDocumentPdf({ title, rows }) {
  await document.fonts.ready;
  const styles = getComputedStyle(document.documentElement);
  const font = styles.getPropertyValue('--font-ui').trim();
  const ink = styles.getPropertyValue('--ink').trim();
  const muted = styles.getPropertyValue('--muted').trim();
  const line = styles.getPropertyValue('--line').trim();
  const canvas = document.createElement('canvas');
  canvas.width = 1190; canvas.height = 1684;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('Your browser could not create the PDF.');
  context.scale(2, 2);
  context.fillStyle = styles.getPropertyValue('--paper').trim();
  context.fillRect(0, 0, 595, 842);

  function text(value, y, size, weight, color = ink) {
    context.fillStyle = color;
    context.font = `${weight} ${size}px ${font}`;
    context.fillText(value, 48, y);
  }
  text('GUC University Scheduling System', 52, 12, 600);
  text(title, 87, 25, 700);
  let y = 110;
  for (const [label, value] of rows) {
    context.fillStyle = line;
    context.fillRect(48, y, 499, 1);
    text(label, y + 21, 11, 600, muted);
    y += 42;
    let row = '';
    context.font = `500 14px ${font}`;
    for (const character of value) {
      if (row && context.measureText(row + character).width > 499) {
        const space = row.lastIndexOf(' ');
        text(space > 0 ? row.slice(0, space) : row, y, 14, 500);
        y += 19;
        row = space > 0 ? row.slice(space + 1) : '';
      }
      row += character;
    }
    text(row, y, 14, 500);
    y += 22;
  }
  return imagePdf([canvasPdfPage(canvas)]);
}

export function saveExtraHoursDocumentPdf(pdf, content) {
  downloadPdf(pdf, content.filename);
}
