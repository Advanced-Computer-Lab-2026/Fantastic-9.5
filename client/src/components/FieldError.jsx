// The error shown under one form field (design.md rule 15). Give the field
// aria-invalid and aria-describedby={id} so screen readers read it with the field.
export function FieldError({ id, children }) {
  if (!children) return null;
  return <p id={id} className="field-error" role="alert">{children}</p>;
}
