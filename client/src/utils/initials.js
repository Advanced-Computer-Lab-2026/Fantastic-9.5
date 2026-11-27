// First and last initials for an avatar, e.g. "Mona Saleh" -> "MS".
export function initials(fullName = '') {
  const words = fullName.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase();
}
