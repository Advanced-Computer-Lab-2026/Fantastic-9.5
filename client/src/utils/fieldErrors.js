// Props for a field that may be invalid (design.md rule 15): spread them on the input, select or
// textarea, and render <FieldError id={id}> under it so screen readers read the message with the field.
export function invalidProps(id, message) {
  return message ? { 'aria-invalid': true, 'aria-describedby': id } : {};
}
