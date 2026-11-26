import { previousPage, replaceRoute } from '../utils/navigation.js';
import { useAppPage } from './useAppPage.js';

function decodeSegment(segment) {
  try { return decodeURIComponent(segment); } catch { return segment; }
}

const listOf = (hash) => (hash ?? '').split('?')[0];

// Record details on their own address (#<base>/<id>) while the list stays mounted, so its search,
// filters, page and tab survive. Opening adds a history entry; closing goes Back to the list when we
// came from it (restoring its scroll) and otherwise replaces the address, so Back never loops.
export function useDetailRoute(base) {
  const page = useAppPage();
  const [route, ...rest] = page.split('?')[0].split('/');
  const id = route === base && rest.length ? rest.map(decodeSegment).join('/') : '';

  // open('64…') → #base/64…; several parts (e.g. open('payment', id)) become separate path segments.
  function open(...parts) {
    window.location.hash = [base, ...parts.map((part) => encodeURIComponent(part))].join('/');
  }
  function close() {
    if (listOf(previousPage()) === base) window.history.back();
    else replaceRoute(base);
  }
  return { id, open, close };
}
