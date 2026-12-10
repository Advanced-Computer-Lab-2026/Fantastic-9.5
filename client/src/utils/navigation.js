// In-app "back" navigation for the hash router.
//
// Every hash change makes a browser history entry, so going back is window.history.back(). The only
// question is whether the previous entry is still inside the app: each entry is stamped with its
// position (history.state.navIndex), and back is in-app only while we are past the first entry this
// tab opened on (or the first one after signing out). Otherwise "back" falls back to the dashboard.
// The pages visited at each position are kept in sessionStorage so the back control can name the
// page it returns to.

const STORE_KEY = 'app-nav-history';

// Names for the back control ("Back to <name>"); keyed by the route's first segment.
const PAGE_NAMES = {
  home: 'dashboard',
  freeRooms: 'free rooms',
  profile: 'my profile',
  notifications: 'notifications',
  students: 'student directory',
  terms: 'terms',
  catalogue: 'catalogue',
  courseOfferings: 'course offerings',
  academicHistory: 'academic history',
  myGraduationPlan: 'graduation plan',
  graduationPlan: 'graduation plan',
  advisors: 'advisors',
  wallet: 'wallet',
  extraHours: 'extra hours',
  preferences: 'preferences',
  schedule: 'my schedule',
  swapGroups: 'swap groups',
  studentSchedule: 'student schedule',
  assignGroup: 'group assignment',
  templates: 'templates',
  createTemplate: 'template',
  editTemplate: 'template',
  scheduleActivity: 'schedule processing history',
  extraHoursFinance: 'extra hours finance',
  extraHoursRequests: 'extra hours requests',
  submittedPlans: 'graduation plans',
  slotRequests: 'slot changes',
  removalRequests: 'course removals',
  calendar: 'calendar',
  pendingWork: 'pending work',
  waitlists: 'waitlists',
  seatManagement: 'seat management',
  publishOfficeHours: 'office hours',
  bookOfficeHours: 'office hours',
  myOfficeHours: 'my office hours',
};

const currentHash = () => window.location.hash.slice(1) || 'home';
const routeKey = (hash) => hash.split(/[/?]/)[0];

function readStore() {
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(STORE_KEY));
    if (stored && Array.isArray(stored.pages) && Number.isInteger(stored.base)) return stored;
  } catch { /* storage unavailable or corrupt: start fresh */ }
  return { base: 0, pages: [] };
}
function writeStore(store) {
  try { window.sessionStorage.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* best effort */ }
}

let store = readStore();

const indexOfEntry = () => {
  const index = window.history.state?.navIndex;
  return Number.isInteger(index) ? index : null;
};

// Stamp the current entry if it is new, and record which page sits at its position.
function track(isNewEntryAfter) {
  let index = indexOfEntry();
  if (index === null) {
    index = isNewEntryAfter === null ? 0 : isNewEntryAfter + 1;
    window.history.replaceState({ ...(window.history.state ?? {}), navIndex: index }, '');
    store.pages = store.pages.slice(0, index); // a new entry discards the old forward entries
    if (index === 0) store.base = 0;
  }
  store.pages[index] = currentHash();
  writeStore(store);
  return index;
}

let current = track(null);
window.addEventListener('hashchange', () => { current = track(current); });

export const canGoBack = () => current > store.base && Boolean(store.pages[current - 1]);

// Human name of a hash route (e.g. 'extraHours/123' → 'extra hours'), or null when unknown.
export const pageName = (hash) => PAGE_NAMES[routeKey(hash)] ?? null;

// Name of the page "back" leads to, for the back control's label.
export function backLabel() {
  if (!canGoBack()) return PAGE_NAMES.home;
  return PAGE_NAMES[routeKey(store.pages[current - 1])] ?? 'previous page';
}

// Return to the page you were on before; with no in-app history (a fresh tab or a link opened
// directly), go to the dashboard.
export function goBack() {
  if (canGoBack()) window.history.back();
  else window.location.hash = 'home';
}

// True for a list route and its detail routes (#students, #students/<id>).
export const isRoute = (page, base) => page === base || page.startsWith(`${base}/`) || page.startsWith(`${base}?`);

// The in-app page before this one (its hash without '#'), or null when there is none.
export const previousPage = () => (canGoBack() ? store.pages[current - 1] : null);

// Swap the current address for another in-app route without adding a history entry (so Back does not
// loop between them). Keeps the entry's position stamp and tells the router.
export function replaceRoute(hash) {
  window.history.replaceState(window.history.state, '', `#${hash}`);
  store.pages[current] = currentHash();
  writeStore(store);
  window.dispatchEvent(new HashChangeEvent('hashchange'));
}

// After signing out, earlier entries belong to the previous session: back never returns to them.
export function resetBackHistory() {
  store.base = current;
  writeStore(store);
}

// replaceState that keeps our stamp, for code that rewrites the current URL (e.g. dropping a query).
export function replaceUrl(url) {
  window.history.replaceState(window.history.state, '', url);
  store.pages[current] = currentHash();
  writeStore(store);
}
