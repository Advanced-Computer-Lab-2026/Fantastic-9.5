// Spreadsheet programs run cells that start with these characters as formulas. A leading apostrophe
// keeps exported text (names, reasons) inert without changing how it reads.
export function neutraliseFormula(value) {
  const text = String(value ?? '');
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}
