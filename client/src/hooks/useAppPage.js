import { useSyncExternalStore } from 'react';

function subscribe(onChange) {
  window.addEventListener('hashchange', onChange);
  return () => window.removeEventListener('hashchange', onChange);
}

// The app has two authenticated views; hash navigation also survives refresh.
export function useAppPage() {
  return useSyncExternalStore(subscribe, () => window.location.hash === '#profile' ? 'profile' : 'home');
}
