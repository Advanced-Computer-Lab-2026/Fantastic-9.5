export function isTextSelected() {
  return Boolean(window.getSelection?.()?.toString());
}
