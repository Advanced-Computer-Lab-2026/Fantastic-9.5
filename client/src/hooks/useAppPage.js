import { useSyncExternalStore } from 'react';

function subscribe(onChange) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

// Hash navigation keeps authenticated views addressable without a new router package.
export function useAppPage() {
  return useSyncExternalStore(subscribe, () => window.location.hash.slice(1) || 'home');
}
